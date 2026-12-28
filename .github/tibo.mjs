// scripts/cloud.js
import { existsSync } from "node:fs";
import { readFile as readFile2, writeFile as writeFile2 } from "node:fs/promises";

// src/posts.js
var profile = "thsottiaux";
var link = "https://x.com/" + profile + "/status/";
var statusURL = "https://codex-resets.com/api/v1/status";
var timelineURL = "https://codex-reset.com/api/feed";
var clock = (item) => Date.parse(item?.time) || 0;
function isResetPost(text) {
  const words = text.replace(/https?:\/\/\S+|@\w+/g, "");
  if (/^\s*RT\b|\b(?:password|router|factory|hard drive|git reset|reset (?:your |the )?(?:device|phone|computer|session))\b/i.test(words)) return false;
  return /\breset(?:s|ting)?\b|\b(?:rate|usage|codex) limits?\b.*\b(?:refill|restore|refresh|back)\w*\b|\b(?:refilled|refreshed|restored)\b.*\blimits?\b|\bback (?:at|to) 100%|\bsomething was pressed\b/i.test(words);
}
function valid(item) {
  return typeof item?.post === "string" && /^\d{15,22}$/.test(item.post) && typeof item.text === "string" && item.text.trim() && item.text.length <= 5e3 && clock(item) > 0 && clock(item) <= Date.now() + 6e4;
}
async function json(request, url, headers = {}) {
  const result = await request(url, { headers, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", signal: AbortSignal.timeout(8e3), redirect: "error" });
  if (!result.ok) throw new Error("\uAC8C\uC2DC\uBB3C \uC870\uD68C \uC2E4\uD328");
  return result.json();
}
async function publicPosts(request) {
  const feed = await json(request, timelineURL);
  if (feed.profile?.handle !== profile || feed.stale || !Array.isArray(feed.tweets)) {
    throw new Error("\uD2F0\uBCF4 \uD53C\uB4DC \uD655\uC778 \uC2E4\uD328");
  }
  return [...feed.tweets, ...feed.radar_context || []].filter((row) => row.url === link + row.id).map((row) => ({ post: row.id, time: row.at, text: row.text })).filter((item) => valid(item) && isResetPost(item.text));
}
async function confirmedPost(request) {
  const row = (await json(request, statusURL)).data?.latest_reset;
  if (row?.source?.type === "observed") return [];
  if (row?.source?.author !== profile || row.source.url !== link + row.id) throw new Error("\uACF5\uC9C0 \uD655\uC778 \uC2E4\uD328");
  return [{ post: row.id, time: row.announced_at, text: row.text?.replaceAll("&amp;", "&") }];
}
async function readPosts(request = fetch, extra = []) {
  const results = await Promise.allSettled([publicPosts(request), confirmedPost(request), ...extra]);
  const health = results.every((result) => result.status === "fulfilled") ? "online" : results.some((result) => result.status === "fulfilled") ? "partial" : "offline";
  const latest = results.flatMap((result) => result.value || []).filter(valid).sort((a, b) => clock(b) - clock(a))[0];
  return { latest, health };
}

// scripts/translate.js
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
var id = "teamwon/opus-mt-en-ko-onnx";
var revision = "02880a71a90306e381027ce6621e38d262fef479";
var options = { revision, cache_dir: ".models" };
var ready;
async function targetVocabulary() {
  const file = "tokenizer_target.json";
  const folder = join(options.cache_dir, id, revision);
  try {
    return JSON.parse(await readFile(join(folder, file), "utf8"));
  } catch {
    const response = await fetch(
      `https://huggingface.co/${id}/resolve/${revision}/${file}`,
      { signal: AbortSignal.timeout(3e4) }
    );
    if (!response.ok) throw new Error("\uD55C\uAD6D\uC5B4 \uC5B4\uD718 \uD30C\uC77C\uC744 \uBC1B\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.");
    const vocab = await response.json();
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, file), JSON.stringify(vocab));
    return vocab;
  }
}
async function load() {
  const { AutoModelForSeq2SeqLM, AutoTokenizer, PreTrainedTokenizer } = await import("@huggingface/transformers");
  const [model, tokenizer, target] = await Promise.all([
    AutoModelForSeq2SeqLM.from_pretrained(id, {
      ...options,
      dtype: "q8",
      session_options: { intraOpNumThreads: 3 }
    }),
    AutoTokenizer.from_pretrained(id, options),
    targetVocabulary()
  ]);
  const decoder = new PreTrainedTokenizer(target, {});
  return async (text) => {
    const input = tokenizer(text);
    const output = await model.generate({ ...input, max_new_tokens: 256, num_beams: 3, no_repeat_ngram_size: 4 });
    return decoder.decode(output.tolist()[0].slice(1).map(Number), { skip_special_tokens: true }).replaceAll("\uCF54\uB371\uC2A4", "Codex").replace(/(\d) (분|시간|일|%)/g, "$1$2").trim();
  };
}
async function translate(text) {
  ready ??= load().catch((error) => {
    ready = null;
    throw error;
  });
  const run = await ready;
  const chunks = text.split(/(https?:\/\/\S+|@[A-Za-z0-9_]+|\n+)/g);
  for (let i = 0; i < chunks.length; i += 2) {
    if (!/[a-z]/i.test(chunks[i])) continue;
    const lines = chunks[i].trim().match(/.{1,350}(?:\s+|$)|.{1,350}/gu);
    const translated = [];
    for (const line of lines) translated.push(await run(line.trim()));
    chunks[i] = chunks[i].replace(/\S.*\S|\S/u, () => translated.join(" "));
  }
  let result = chunks.join("").replace(/즐겨!/g, "\uC990\uAC81\uAC8C \uC0AC\uC6A9\uD558\uC138\uC694!");
  if (/\bP[SD]T\b/i.test(text) && !/P[SD]T|서부|태평양/i.test(result)) {
    result += " (\uBBF8\uAD6D \uC11C\uBD80 \uC2DC\uAC04 \uAE30\uC900)";
  }
  if (!/[가-힣]/.test(result) || result.includes("<unk>")) throw new Error("\uD55C\uAD6D\uC5B4 \uBC88\uC5ED\uC744 \uD655\uC778\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4.");
  return result;
}

// scripts/translation.js
async function fetchKorean(post, request = fetch) {
  if (!/^\d{15,22}$/.test(post)) return null;
  try {
    const response = await request("https://codex-resets.com/ko.md", {
      signal: AbortSignal.timeout(3500)
    });
    if (!response.ok) return null;
    const sections = (await response.text()).replaceAll("\r", "").split(/^### /m);
    const link2 = "](https://x.com/thsottiaux/status/" + post + ")";
    const section = sections.slice(1).find((entry) => entry.includes(link2));
    if (!section) return null;
    const korean = section.split(link2)[0].split("\n").filter((line) => line.startsWith(">")).map((line) => line.replace(/^> ?/, "")).join("\n").trim();
    return /[가-힣]/.test(korean) ? korean : null;
  } catch {
    return null;
  }
}

// public/translation.json
var translation_default = {
  post: "2137338978378641753",
  korean: "\uC624\uB298 \uC624\uD6C4 4\uC2DC(\uBBF8\uAD6D \uC11C\uBD80 \uC2DC\uAC04)\uC5D0 \uBB54\uAC00\uB97C \uB20C\uB800\uC5B4\uC694. \uB2E4\uB4E4 \uB208\uCE58\uCC44\uAE30\uAE4C\uC9C0\uB294 10~15\uBD84 \uC815\uB3C4 \uAC78\uB824\uC694."
};

// scripts/cloud.js
var read = async (path) => JSON.parse(await readFile2(path, "utf8"));
var save = (path, item) => writeFile2(path, JSON.stringify(item, null, 2) + "\n");
async function check() {
  const { latest, health } = await readPosts();
  console.log("Sources:", health);
  if (!latest) throw new Error("No verified post available");
  const previous = existsSync("latest.json") ? await read("latest.json") : null;
  if (valid(previous) && (clock(previous) > clock(latest) || previous.post === latest.post && previous.text === latest.text && previous.korean)) {
    console.log("Already translated:", previous.post);
    return;
  }
  await save("pending.json", latest);
  console.log("New reset post:", latest.post);
}
async function processPost() {
  const item = await read("pending.json");
  if (!valid(item)) throw new Error("Invalid post");
  const manual = item.post === translation_default.post;
  let korean = manual ? translation_default.korean : null;
  if (!korean) {
    try {
      korean = await translate(item.text);
      item.ai = true;
    } catch {
      korean = await fetchKorean(item.post);
    }
  }
  if (!korean || !/[가-힣]/.test(korean)) throw new Error("No translation, retaining previous post");
  await save("latest.json", { ...item, korean });
  console.log("Translated:", item.post, manual ? "reviewed" : item.ai ? "OPUS-MT" : "Korean source");
}
var mode = process.argv[2];
if (mode === "check") await check();
if (mode === "translate") await processPost();
if (mode === "test") {
  const output = await translate("Another reset is coming tomorrow at 4pm PST.");
  if (!output.includes("\uB0B4\uC77C")) throw new Error("Translation test failed");
  console.log("OPUS-MT test passed:", output);
}
