// scripts/cloud.js
import { existsSync } from "node:fs";
import { readFile as readFile4, writeFile as writeFile3 } from "node:fs/promises";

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

// scripts/refresh-search.js
import { readFile as readFile3 } from "node:fs/promises";

// public/translation.json
var translation_default = {
  post: "2137338978378641753",
  korean: "\uC624\uB298 \uC624\uD6C4 4\uC2DC(\uBBF8\uAD6D \uC11C\uBD80 \uC2DC\uAC04)\uC5D0 \uBB54\uAC00\uB97C \uB20C\uB800\uC5B4\uC694. \uB2E4\uB4E4 \uB208\uCE58\uCC44\uAE30\uAE4C\uC9C0\uB294 10~15\uBD84 \uC815\uB3C4 \uAC78\uB824\uC694."
};

// src/feed.js
var endpoint = "https://codex-resets.com/api/v1/resets";
var postPattern = /^https:\/\/x\.com\/thsottiaux\/status\/(\d{15,22})$/;
var pollInterval = 5 * 6e4;
function isInstant(value) {
  return typeof value === "string" && /^\d{4}-\d\d-\d\dT/.test(value) && value.endsWith("Z") && Number.isFinite(Date.parse(value));
}
function validateFeed(feed) {
  if (!isInstant(feed?.generated) || !Array.isArray(feed.events) || !feed.events.length) {
    throw new Error("\uB9AC\uC14B \uAE30\uB85D\uC774 \uBE44\uC5B4 \uC788\uAC70\uB098 \uAE30\uC900 \uC2DC\uAC01\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.");
  }
  const unique = /* @__PURE__ */ new Map();
  for (const event of feed.events) {
    if (!isInstant(event?.time) || !["regular", "banked"].includes(event.type) || typeof event.post !== "string" || !/^\d{15,22}$/.test(event.post) || typeof event.observed !== "boolean") {
      throw new Error("\uB9AC\uC14B \uAE30\uB85D\uC758 \uD615\uC2DD\uC774 \uC62C\uBC14\uB974\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.");
    }
    unique.set(event.post, event);
  }
  const ordered = [...unique.values()].sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
  const latest = ordered.find((event) => !event.observed);
  const events = ordered.map(({ post, time, type, observed }) => ({ post, time, type, observed }));
  if (latest) {
    const tweet = events.find((event) => event.post === latest.post);
    if (typeof latest.text === "string" && latest.text.trim()) tweet.text = latest.text.trim();
    const korean = translation_default.post === tweet.post ? translation_default.korean : latest.korean;
    if (typeof korean === "string" && /[가-힣]/.test(korean)) tweet.korean = korean.trim();
  }
  return { generated: feed.generated, events };
}
function fromAPI(row) {
  const source2 = row?.source;
  if (!["observed", "x_post"].includes(source2?.type)) throw new Error("\uC54C \uC218 \uC5C6\uB294 \uCD9C\uCC98\uC785\uB2C8\uB2E4.");
  if (source2.type === "x_post" && source2.author !== "thsottiaux") {
    throw new Error("\uD2B8\uC717 \uC791\uC131\uC790\uB97C \uD655\uC778\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.");
  }
  return {
    post: postPattern.exec(source2.url)?.[1],
    time: row.announced_at,
    type: row.reset_type,
    observed: source2.type === "observed",
    text: typeof row.text === "string" ? row.text.replaceAll("&amp;", "&") : void 0
  };
}
async function loadFeed(request = fetch) {
  const url = new URL(endpoint);
  url.searchParams.set("limit", "100");
  const signal = AbortSignal.timeout(15e3);
  const cursors = /* @__PURE__ */ new Set();
  const events = [];
  let generated;
  while (true) {
    const response = await request(url.href, { signal, cache: "no-store", credentials: "omit" });
    if (!response.ok) throw new Error("\uAE30\uB85D\uC744 \uAC00\uC838\uC62C \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.");
    const page = await response.json();
    if (!Array.isArray(page?.data) || typeof page.pagination?.has_more !== "boolean") {
      throw new Error("\uAE30\uB85D \uBAA9\uB85D\uC744 \uC77D\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.");
    }
    generated ??= page.meta?.generated_at;
    events.push(...page.data.map(fromAPI));
    if (!page.pagination.has_more) break;
    const cursor = page.pagination.next_cursor;
    if (!cursor || cursors.has(cursor) || cursors.size >= 100) {
      throw new Error("\uB2E4\uC74C \uAE30\uB85D \uD398\uC774\uC9C0\uB97C \uD655\uC778\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.");
    }
    cursors.add(cursor);
    url.searchParams.set("cursor", cursor);
  }
  return validateFeed({ generated, events });
}

// scripts/search.js
import { readFile as readFile2, writeFile as writeFile2 } from "node:fs/promises";

// src/snapshot.json
var snapshot_default = {
  generated: "2026-12-28T05:48:59.923Z",
  events: [
    { post: "2137338978378641753", time: "2026-12-28T00:04:56.000Z", type: "regular", observed: false, text: "At 4pm PST today, something was pressed. It takes 10-15 minutes for the world to notice." },
    { post: "2136995593327456383", time: "2026-12-27T01:20:27.000Z", type: "regular", observed: false },
    { post: "2136595292728484104", time: "2026-12-25T22:49:48.000Z", type: "regular", observed: false },
    { post: "2134413765903069224", time: "2026-12-19T22:21:11.000Z", type: "regular", observed: false },
    { post: "2131602423676641488", time: "2026-12-12T04:09:55.000Z", type: "regular", observed: false },
    { post: "2128395632465576043", time: "2026-12-03T07:47:17.000Z", type: "regular", observed: false },
    { post: "2127987172976529572", time: "2026-12-02T04:44:12.000Z", type: "regular", observed: false },
    { post: "2125853628250599730", time: "2026-11-26T07:26:16.000Z", type: "banked", observed: false },
    { post: "2125299248782778588", time: "2026-11-24T18:43:21.000Z", type: "banked", observed: false },
    { post: "2120999993079451919", time: "2026-11-12T21:59:39.000Z", type: "banked", observed: false },
    { post: "2117035794678546764", time: "2026-11-01T23:27:20.000Z", type: "banked", observed: false },
    { post: "2116692529970311254", time: "2026-11-01T00:43:20.000Z", type: "banked", observed: false },
    { post: "2115330127886463244", time: "2026-10-28T06:29:38.000Z", type: "regular", observed: false },
    { post: "2114588174249071102", time: "2026-10-26T07:00:00.000Z", type: "regular", observed: true },
    { post: "2114237083652882932", time: "2026-10-25T06:06:16.000Z", type: "regular", observed: false },
    { post: "2113492502355562875", time: "2026-10-23T17:00:00.000Z", type: "regular", observed: true },
    { post: "2113162413008884099", time: "2026-10-22T17:00:00.000Z", type: "regular", observed: true },
    { post: "2112432076767289678", time: "2026-10-20T06:33:48.000Z", type: "regular", observed: false },
    { post: "2111566005684289735", time: "2026-10-17T21:12:21.000Z", type: "regular", observed: false },
    { post: "2110618732666257557", time: "2026-10-15T06:28:13.000Z", type: "regular", observed: false },
    { post: "2109873287853707513", time: "2026-10-13T05:06:06.000Z", type: "regular", observed: false },
    { post: "2109132167112782291", time: "2026-10-11T04:01:09.000Z", type: "regular", observed: false },
    { post: "2108040921044639779", time: "2026-10-08T03:44:55.000Z", type: "banked", observed: false },
    { post: "2107676072871600470", time: "2026-10-07T03:35:09.000Z", type: "regular", observed: false },
    { post: "2106131810921136451", time: "2026-10-02T21:18:48.000Z", type: "regular", observed: false },
    { post: "2105120226027450685", time: "2026-09-29T19:00:00.000Z", type: "banked", observed: true },
    { post: "2103911959544610829", time: "2026-09-26T18:17:54.000Z", type: "regular", observed: false },
    { post: "2102463847714247142", time: "2026-09-22T18:23:37.000Z", type: "banked", observed: false },
    { post: "2098685367058612394", time: "2026-09-12T08:09:17.000Z", type: "regular", observed: false },
    { post: "2097174560412246215", time: "2026-09-08T01:56:57.501Z", type: "regular", observed: true },
    { post: "2096035437299237298", time: "2026-09-05T00:39:25.000Z", type: "banked", observed: false },
    { post: "2095651088502591861", time: "2026-09-03T23:12:09.000Z", type: "banked", observed: false },
    { post: "2094251180121854309", time: "2026-08-31T02:29:25.000Z", type: "regular", observed: false },
    { post: "2093801758665715784", time: "2026-08-29T20:43:34.000Z", type: "regular", observed: false },
    { post: "2093014447833116908", time: "2026-08-27T16:35:05.000Z", type: "regular", observed: false },
    { post: "2092311059197808936", time: "2026-08-25T14:30:00.000Z", type: "regular", observed: true },
    { post: "2091688655828246890", time: "2026-08-24T00:46:51.000Z", type: "regular", observed: false },
    { post: "2090766694897619318", time: "2026-08-21T11:43:19.000Z", type: "banked", observed: false },
    { post: "2087706104814023111", time: "2026-08-13T01:01:37.000Z", type: "regular", observed: false },
    { post: "2086972802457063486", time: "2026-08-11T00:27:44.000Z", type: "regular", observed: false },
    { post: "2086188036493344823", time: "2026-08-08T20:29:22.000Z", type: "regular", observed: false },
    { post: "2083395449814229287", time: "2026-08-01T03:32:37.000Z", type: "regular", observed: false },
    { post: "2082317452755751098", time: "2026-07-29T04:09:02.000Z", type: "regular", observed: false },
    { post: "2081940052154933696", time: "2026-07-28T03:09:23.000Z", type: "regular", observed: false },
    { post: "2081096447718723984", time: "2026-07-25T19:17:12.000Z", type: "regular", observed: false },
    { post: "2079609157934886975", time: "2026-07-21T16:47:15.000Z", type: "regular", observed: false },
    { post: "2078320950488297917", time: "2026-07-18T03:28:22.000Z", type: "regular", observed: false },
    { post: "2077607697487188198", time: "2026-07-16T04:14:09.000Z", type: "regular", observed: false },
    { post: "2077114635308986427", time: "2026-07-14T19:34:54.000Z", type: "regular", observed: false },
    { post: "2076735790567338203", time: "2026-07-13T18:29:31.000Z", type: "regular", observed: false },
    { post: "2076418567143408112", time: "2026-07-12T21:28:59.000Z", type: "regular", observed: false },
    { post: "2075820987833274448", time: "2026-07-11T05:54:25.000Z", type: "regular", observed: false },
    { post: "2075641131002700120", time: "2026-07-10T17:59:43.000Z", type: "regular", observed: false },
    { post: "2075330198887940337", time: "2026-07-09T21:24:11.000Z", type: "regular", observed: false },
    { post: "2071740419030053227", time: "2026-06-29T23:39:41.000Z", type: "regular", observed: false },
    { post: "2071381664853319742", time: "2026-06-28T23:54:07.000Z", type: "regular", observed: false },
    { post: "2070653282440405046", time: "2026-06-26T23:39:48.000Z", type: "regular", observed: false },
    { post: "2067399435009622521", time: "2026-06-18T00:10:10.000Z", type: "regular", observed: false },
    { post: "2062329981548802523", time: "2026-06-04T00:25:58.000Z", type: "regular", observed: false },
    { post: "2061106703446450392", time: "2026-05-31T15:25:06.000Z", type: "regular", observed: false },
    { post: "2058280452851638313", time: "2026-05-23T20:14:35.000Z", type: "regular", observed: false },
    { post: "2055707616605835333", time: "2026-05-16T17:51:03.000Z", type: "regular", observed: false },
    { post: "2048997818673537399", time: "2026-04-28T05:28:43.000Z", type: "regular", observed: false },
    { post: "2046367145588916687", time: "2026-04-20T23:15:21.000Z", type: "regular", observed: false },
    { post: "2044943514832871564", time: "2026-04-17T00:58:21.000Z", type: "regular", observed: false },
    { post: "2042299371602264319", time: "2026-04-09T17:51:28.000Z", type: "regular", observed: false },
    { post: "2041655710346572085", time: "2026-04-07T23:13:48.000Z", type: "regular", observed: false },
    { post: "2039248564967424483", time: "2026-04-01T07:48:39.000Z", type: "regular", observed: false },
    { post: "2037346989244096581", time: "2026-03-27T01:52:28.000Z", type: "regular", observed: false },
    { post: "2031605592352313567", time: "2026-03-11T05:38:13.000Z", type: "regular", observed: false },
    { post: "2031216405266481489", time: "2026-03-10T03:51:43.000Z", type: "regular", observed: false },
    { post: "2030474136024400173", time: "2026-03-08T02:42:13.000Z", type: "regular", observed: false },
    { post: "2029308599835738218", time: "2026-03-04T21:30:47.000Z", type: "regular", observed: false },
    { post: "2028649088594436225", time: "2026-03-03T01:50:07.000Z", type: "regular", observed: false },
    { post: "2004100061933064395", time: "2025-12-25T08:01:03.000Z", type: "regular", observed: false },
    { post: "2002137269134819610", time: "2025-12-19T22:01:37.000Z", type: "regular", observed: false },
    { post: "2001114683047317723", time: "2025-12-17T02:18:14.000Z", type: "regular", observed: false },
    { post: "1995988609896513743", time: "2025-12-02T22:49:02.000Z", type: "regular", observed: false },
    { post: "1992370994028388670", time: "2025-11-22T23:13:56.000Z", type: "regular", observed: false },
    { post: "1986166501435711936", time: "2025-11-05T20:19:29.000Z", type: "regular", observed: false },
    { post: "1968163721034994139", time: "2025-09-17T04:02:52.000Z", type: "regular", observed: false }
  ]
};

// src/summaries.json
var summaries_default = {
  "2138086935554113935": "\uD55C\uAD6D \uC2DC\uAC04 12\uC6D4 30\uC77C \uC624\uC804 11\uC2DC\uAE4C\uC9C0 \uC21C\uCC28 \uBC18\uC601 \uC608\uC815",
  "2137338978378641753": "\uB9AC\uC14B \uBC18\uC601\uAE4C\uC9C0 10~15\uBD84 \uC815\uB3C4 \uAC78\uB9BD\uB2C8\uB2E4.",
  "2136995593327456383": "\uC9C0\uC5F0\uB410\uB358 \uB9AC\uC14B \uCC98\uB9AC \uC644\uB8CC",
  "2136595292728484104": "\uC5F0\uD734 \uCCAB \uB9AC\uC14B \uC801\uC6A9 \uBC0F \uB450 \uBC88\uC9F8 \uB9AC\uC14B \uC608\uACE0",
  "2134413765903069224": "\uC8FC\uB9D0\uC744 \uC55E\uB450\uACE0 \uC0AC\uC6A9 \uD55C\uB3C4 100% \uBCF5\uAD6C",
  "2131602423676641488": "GPT-6.3 Astra \uCD9C\uC2DC \uAE30\uB150 \uB9AC\uC14B",
  "2128395632465576043": "Codex \uB9AC\uC14B \uC801\uC6A9 \uC644\uB8CC \uD655\uC778",
  "2127987172976529572": "\uB9AC\uC14B \uC801\uC6A9 \uC644\uB8CC \uBC0F \uB2E4\uC74C \uB0A0 \uCD94\uAC00 \uB9AC\uC14B \uC608\uACE0",
  "2125853628250599730": "\uC801\uB9BD \uB9AC\uC14B \uD65C\uC131\uD654",
  "2125299248782778588": "ChatGPT Business \uD300\uC5D0 \uC801\uB9BD \uB9AC\uC14B \uC81C\uACF5",
  "2120999993079451919": "\uACC4\uC815\uBCC4 \uC801\uB9BD \uB9AC\uC14B \uC21C\uCC28 \uC801\uC6A9 \uC548\uB0B4",
  "2117035794678546764": "28\uC77C \uCC4C\uB9B0\uC9C0 \uB9C8\uC9C0\uB9C9 \uC801\uB9BD\uBD84 \uC9C0\uAE09",
  "2116692529970311254": "28\uC77C \uCC4C\uB9B0\uC9C0 \uCCAB \uBC88\uC9F8 \uC801\uB9BD\uBD84 \uC9C0\uAE09",
  "2115330127886463244": "\uB9AC\uC14B \uC644\uB8CC \uBC0F \uD6C4\uC18D \uC18C\uC2DD \uC608\uACE0",
  "2114588174249071102": "Codex \uC0AC\uC6A9 \uD55C\uB3C4 \uCD08\uAE30\uD654 \uAD00\uCE21",
  "2114237083652882932": "\uC804\uCCB4 \uACC4\uC815\uC5D0 \uB9AC\uC14B \uBC18\uC601 \uC644\uB8CC",
  "2113492502355562875": "Codex \uC0AC\uC6A9 \uD55C\uB3C4 \uCD08\uAE30\uD654 \uAD00\uCE21",
  "2113162413008884099": "Codex \uC0AC\uC6A9 \uD55C\uB3C4 \uCD08\uAE30\uD654 \uAD00\uCE21",
  "2112432076767289678": "28\uC77C \uCC4C\uB9B0\uC9C0 15\uC77C \uCC28 \uB9AC\uC14B",
  "2111566005684289735": "\uC8FC\uB9D0 \uB9AC\uC14B \uC644\uB8CC",
  "2110618732666257557": "\uC0AC\uC6A9 \uD55C\uB3C4 \uCD08\uAE30\uD654 \uC644\uB8CC \uC548\uB0B4",
  "2109873287853707513": "\uCD94\uAC00 \uB9AC\uC14B \uC801\uC6A9 \uC644\uB8CC",
  "2109132167112782291": "\uACC4\uC815\uBCC4 \uB9AC\uC14B \uBC18\uC601 \uC644\uB8CC",
  "2108040921044639779": "\uC804\uCCB4 \uACC4\uC815\uC758 \uC801\uB9BD \uB9AC\uC14B \uC801\uC6A9 \uD655\uC778",
  "2107676072871600470": "\uCEE4\uBBA4\uB2C8\uD2F0 \uD22C\uD45C\uC5D0 \uB530\uB978 \uB9AC\uC14B",
  "2106131810921136451": "\uC804\uCCB4 \uB9AC\uC14B \uBC18\uC601 \uC644\uB8CC",
  "2105120226027450685": "\uC801\uB9BD \uB9AC\uC14B \uAD00\uCE21",
  "2103911959544610829": "\uC8FC\uB9D0 \uB9AC\uC14B \uC804\uCCB4 \uC801\uC6A9 \uC644\uB8CC",
  "2102463847714247142": "Sol\xB7Luna \uCD9C\uC2DC\uC640 \uD568\uAED8 \uC720\uB8CC \uD50C\uB79C\uC5D0 \uC801\uB9BD \uB9AC\uC14B \uC81C\uACF5",
  "2098685367058612394": "\uB9AC\uC14B \uC21C\uCC28 \uC801\uC6A9 \uC644\uB8CC",
  "2097174560412246215": "Astra \uCD9C\uC2DC \uC774\uD6C4 \uCD94\uAC00 \uB9AC\uC14B \uAD00\uCE21",
  "2096035437299237298": "Astra \uCD9C\uC2DC \uAE30\uB150 \uC720\uB8CC \uD50C\uB79C \uC801\uB9BD \uB9AC\uC14B",
  "2095651088502591861": "Astra \uC774\uC6A9 \uB300\uAE30\uC77C\uC5D0 \uB530\uB978 \uB9AC\uC14B \uC801\uB9BD \uC548\uB0B4",
  "2094251180121854309": "\uD65C\uC131 \uC0AC\uC6A9\uC790 2,500\uB9CC \uBA85 \uAE30\uB150 \uB9AC\uC14B",
  "2093801758665715784": "\uC0AC\uC6A9\uB7C9 \uC9D1\uACC4 \uAC1C\uC120 \uBC0F \uC720\uB8CC \uD50C\uB79C \uB9AC\uC14B",
  "2093014447833116908": "ChatGPT Work\xB7Codex \uC0AC\uC6A9 \uD55C\uB3C4 \uCD08\uAE30\uD654",
  "2092311059197808936": "\uCD94\uAC00 \uB9AC\uC14B \uAD00\uCE21",
  "2091688655828246890": "\uC0AC\uC6A9\uB7C9 \uBB38\uC81C \uAC1C\uC120 \uD6C4 \uB9AC\uC14B \uBC18\uC601 \uC644\uB8CC",
  "2090766694897619318": "\uD65C\uC131 \uC0AC\uC6A9\uC790 2,000\uB9CC \uBA85 \uAE30\uB150 \uC801\uB9BD \uB9AC\uC14B",
  "2087706104814023111": "\uD65C\uC131 \uC0AC\uC6A9\uC790 1,500\uB9CC \uBA85 \uAE30\uB150 \uB9AC\uC14B",
  "2086972802457063486": "\uB9AC\uC14B \uC801\uC6A9 \uC644\uB8CC",
  "2086188036493344823": "GPT-5.6 Sol \uAE30\uB150 \uC720\uB8CC \uD50C\uB79C \uB9AC\uC14B",
  "2083395449814229287": "Codex\xB7ChatGPT Work \uC8FC\uB9D0 \uB9AC\uC14B",
  "2082317452755751098": "Sol \uC0AC\uC6A9\uB7C9 \uC548\uB0B4 \uBC0F \uD55C\uB3C4 \uCD08\uAE30\uD654",
  "2081940052154933696": "\uC720\uB8CC \uC0AC\uC6A9\uC790 \uC804\uCCB4 \uB9AC\uC14B",
  "2081096447718723984": "\uC11C\uBE44\uC2A4 \uC7A5\uC560 \uBCF5\uAD6C \uD6C4 \uC804\uCCB4 \uB9AC\uC14B",
  "2079609157934886975": "\uD65C\uC131 \uC0AC\uC6A9\uC790 1,000\uB9CC \uBA85 \uAE30\uB150 \uB9AC\uC14B",
  "2078320950488297917": "\uC720\uB8CC \uC0AC\uC6A9\uC790 \uC8FC\uB9D0 \uB9AC\uC14B",
  "2077607697487188198": "\uD65C\uC131 \uC0AC\uC6A9\uC790 900\uB9CC \uBA85 \uAE30\uB150 \uC8FC\uAC04 \uD55C\uB3C4 \uBCF5\uAD6C",
  "2077114635308986427": "\uD65C\uC131 \uC0AC\uC6A9\uC790 800\uB9CC \uBA85 \uAE30\uB150 \uB9AC\uC14B",
  "2076735790567338203": "\uD65C\uC131 \uC0AC\uC6A9\uC790 700\uB9CC \uBA85 \uAE30\uB150 \uB9AC\uC14B",
  "2076418567143408112": "\uC0AC\uC6A9\uC790 50\uB9CC \uBA85 \uB300\uC0C1 \uB9AC\uC14B",
  "2075820987833274448": "\uC804\uCCB4 \uC0AC\uC6A9\uC790 \uB300\uC0C1 \uC21C\uCC28 \uB9AC\uC14B",
  "2075641131002700120": "\uC0AC\uC6A9 \uD55C\uB3C4 \uCD08\uAE30\uD654 \uBC0F \uB2F9\uC77C \uCD94\uAC00 \uB9AC\uC14B \uC608\uACE0",
  "2075330198887940337": "ChatGPT Work\xB7Codex \uC804\uCCB4 \uB9AC\uC14B",
  "2071740419030053227": "\uC0AC\uC6A9\uB7C9 \uC870\uC0AC \uD6C4 \uD55C\uB3C4 \uBCF5\uAD6C \uBC0F \uCD94\uAC00 \uC801\uB9BD \uC548\uB0B4",
  "2071381664853319742": "\uC0AC\uC6A9\uB7C9 \uC870\uC0AC \uC911 \uC804\uCCB4 \uD55C\uB3C4 \uCD08\uAE30\uD654",
  "2070653282440405046": "\uC0AC\uC6A9\uB7C9 \uBB38\uC81C \uB300\uC751\uC744 \uC704\uD55C \uB9AC\uC14B",
  "2067399435009622521": "\uC804\uCCB4 \uD55C\uB3C4 \uCD08\uAE30\uD654\uC640 \uC801\uB9BD \uB9AC\uC14B \uB3D9\uC2DC \uC81C\uACF5",
  "2062329981548802523": "\uC11C\uBE44\uC2A4 \uC548\uC815\uC131 \uBB38\uC81C\uB85C \uC720\uB8CC \uD50C\uB79C \uB9AC\uC14B",
  "2061106703446450392": "\uC720\uB8CC \uD50C\uB79C\uC758 \uC8FC\uAC04\xB7\uC2DC\uAC04 \uD55C\uB3C4 \uBCF5\uAD6C",
  "2058280452851638313": "\uC7A5\uC2DC\uAC04 \uC138\uC158\uC758 \uCE90\uC2DC \uBB38\uC81C \uD574\uACB0 \uD6C4 \uB9AC\uC14B",
  "2055707616605835333": "\uBAA8\uB4E0 \uC720\uB8CC \uD50C\uB79C\uC758 \uC0AC\uC6A9 \uD55C\uB3C4 \uCD08\uAE30\uD654",
  "2048997818673537399": "GPT-5.5 \uC774\uC6A9\uC744 \uC704\uD55C \uC720\uB8CC \uD50C\uB79C \uB9AC\uC14B",
  "2046367145588916687": "\uC11C\uBE44\uC2A4 \uC7A5\uC560 \uC644\uD654 \uD6C4 \uB9AC\uC14B \uC608\uACE0",
  "2044943514832871564": "Codex \uCD9C\uC2DC 1\uC8FC\uB144 \uAE30\uB150 \uC804\uCCB4 \uB9AC\uC14B",
  "2042299371602264319": "\uC2E0\uADDC \uC694\uAE08\uC81C \uCD9C\uC2DC \uAE30\uB150 \uB9AC\uC14B",
  "2041655710346572085": "\uC8FC\uAC04 \uC0AC\uC6A9\uC790 300\uB9CC \uBA85 \uAE30\uB150 \uB9AC\uC14B",
  "2039248564967424483": "\uD55C\uB3C4 \uB3C4\uB2EC \uC0AC\uB840 \uC99D\uAC00\uC5D0 \uB530\uB978 \uC120\uC81C\uC801 \uB9AC\uC14B",
  "2037346989244096581": "\uD50C\uB7EC\uADF8\uC778 \uCD9C\uC2DC \uAE30\uB150 \uC804\uCCB4 \uD50C\uB79C \uB9AC\uC14B",
  "2031605592352313567": "\uC11C\uBE44\uC2A4 \uC548\uC815\uD654 \uD6C4 \uB9AC\uC14B \uC2DC\uC791",
  "2031216405266481489": "\uC11C\uBE44\uC2A4 \uBCF5\uAD6C\uC5D0 \uB530\uB978 \uB9AC\uC14B \uC608\uACE0",
  "2030474136024400173": "\uC0AC\uC6A9\uB7C9 \uAD00\uB828 \uC81C\uBCF4\uC5D0 \uB530\uB978 Plus\xB7Pro \uB9AC\uC14B",
  "2029308599835738218": "\uD504\uB85C\uBAA8\uC158 \uD55C\uB3C4 \uC801\uC6A9 \uC624\uB958 \uC218\uC815 \uD6C4 \uB9AC\uC14B",
  "2028649088594436225": "\uC694\uCCAD \uCC28\uB2E8 \uBB38\uC81C \uD574\uACB0 \uD6C4 \uB9AC\uC14B \uC548\uB0B4",
  "2004100061933064395": "\uC5F0\uB9D0 \uAE30\uB150 \uC0AC\uC6A9 \uD55C\uB3C4 \uB9AC\uC14B \uBC0F \uD655\uB300",
  "2002137269134819610": "\uC0AC\uC6A9\uB7C9 \uC9D1\uACC4 \uC2DC\uC2A4\uD15C \uAC1C\uD3B8\uC5D0 \uB530\uB978 \uB9AC\uC14B",
  "2001114683047317723": "\uC11C\uBE44\uC2A4 \uC774\uC6A9 \uBD88\uD3B8\uC5D0 \uB530\uB978 \uC804\uCCB4 \uB9AC\uC14B",
  "1995988609896513743": "\uC11C\uBE44\uC2A4 \uBB38\uC81C \uC644\uD654\uB97C \uC704\uD55C \uC804\uCCB4 \uB9AC\uC14B",
  "1992370994028388670": "\uBBF8\uAD6D \uC9C0\uC5ED \uC9C0\uC5F0 \uD604\uC0C1 \uBCF4\uC0C1 \uB9AC\uC14B",
  "1986166501435711936": "\uC11C\uBE44\uC2A4 \uC7A5\uC560 \uBCF5\uAD6C \uD6C4 \uB9AC\uC14B",
  "1968163721034994139": "GPT-5-Codex \uC774\uC6A9 \uC9C0\uC5F0 \uBCF4\uC0C1 \uB9AC\uC14B"
};

// src/model.js
var zones = {
  KST: { id: "Asia/Seoul", name: "\uD55C\uAD6D \uC2DC\uAC04" },
  PT: { id: "America/Los_Angeles", name: "\uD2F0\uBCF4 \uC2DC\uAC04" },
  UTC: { id: "UTC", name: "\uD611\uC815 \uC138\uACC4\uC2DC" }
};
var types = { regular: "\uC77C\uBC18 \uB9AC\uC14B", banked: "\uC801\uB9BD \uB9AC\uC14B" };
var weekdays = ["\uC77C", "\uC6D4", "\uD654", "\uC218", "\uBAA9", "\uAE08", "\uD1A0"];
var dayMs = 864e5;
var formatters = /* @__PURE__ */ new Map();
function localTime(time, zone) {
  if (!formatters.has(zone)) {
    formatters.set(zone, new Intl.DateTimeFormat("en-CA", {
      timeZone: zones[zone].id,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hourCycle: "h23",
      hour: "2-digit",
      minute: "2-digit"
    }));
  }
  const parts = formatters.get(zone).formatToParts(new Date(time));
  const { year, month, day, hour, minute } = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const date = `${year}-${month}-${day}`;
  const weekday = new Date(date).getUTCDay();
  const clock2 = `${hour}:${minute}`;
  return {
    date,
    weekday,
    clock: clock2,
    label: `${year}\uB144 ${+month}\uC6D4 ${+day}\uC77C (${weekdays[weekday]}) ${clock2} ${zone}`
  };
}
function stats(events, today) {
  const intervals = events.slice(1).map((item, i) => (Date.parse(events[i].time) - Date.parse(item.time)) / dayMs);
  return {
    total: events.length,
    month: events.filter((item) => item.date.startsWith(today.slice(0, 7))).length,
    average: intervals.length ? (intervals.reduce((a, b) => a + b, 0) / intervals.length).toFixed(1) : "\u2014",
    longest: intervals.length ? Math.max(...intervals).toFixed(1) : "\u2014"
  };
}
function historySummary(events) {
  const banked = events.filter((event) => event.type === "banked").length;
  const average = stats(events, events[0].date).average;
  return `${events.at(-1).date}\uBD80\uD130 ${events[0].date}\uAE4C\uC9C0 \uC77C\uBC18 \uB9AC\uC14B ${events.length - banked}\uD68C, \uC801\uB9BD \uB9AC\uC14B ${banked}\uD68C\uAC00 \uAE30\uB85D\uB410\uC2B5\uB2C8\uB2E4.` + (events.length > 1 ? ` \uD3C9\uADE0 \uAC04\uACA9\uC740 ${average}\uC77C\uC774\uBA70 \uB2E4\uC74C \uB9AC\uC14B\uC744 \uC608\uCE21\uD558\uB294 \uC218\uCE58\uB294 \uC544\uB2D9\uB2C8\uB2E4.` : "");
}

// scripts/search.js
var site = "Codex Reset KR";
var source = "https://codex-resets.com/ko";
var pages = [
  [
    "overview",
    "",
    "\uCF54\uB371\uC2A4 \uB9AC\uC14B \uC2DC\uAC04 \xB7 \uD2F0\uBCF4 \uCD5C\uC2E0 \uACF5\uC9C0 | Codex Reset KR",
    "\uC624\uB298 \uCF54\uB371\uC2A4 \uB9AC\uC14B\uC774 \uC788\uC5C8\uB098\uC694? \uD55C\uAD6D \uC2DC\uAC04 \uAE30\uC900 \uB9C8\uC9C0\uB9C9 \uC0AC\uC6A9 \uD55C\uB3C4 \uCD08\uAE30\uD654 \uC2DC\uAC01\uACFC \uB9AC\uC14B \uCE98\uB9B0\uB354\uB97C \uD655\uC778\uD558\uACE0 \uD2F0\uBCF4\uC758 \uCD5C\uC2E0 \uD2B8\uC717\uC744 \uD55C\uAD6D\uC5B4 \uBC88\uC5ED\uACFC \uC6D0\uBB38\uC73C\uB85C \uC77D\uC5B4\uBCF4\uC138\uC694."
  ],
  [
    "history",
    "history.html",
    "\uCF54\uB371\uC2A4 \uB9AC\uC14B \uAE30\uB85D\uACFC \uD3C9\uADE0 \uC8FC\uAE30 | Codex Reset KR",
    "\uCF54\uB371\uC2A4 \uB9AC\uC14B\uC740 \uD3C9\uADE0 \uBA70\uCE60 \uAC04\uACA9\uC73C\uB85C \uC77C\uC5B4\uB0AC\uC744\uAE4C\uC694? \uC77C\uBC18 \uB9AC\uC14B\uACFC \uC801\uB9BD \uB9AC\uC14B\uC744 \uB0A0\uC9DC\uBCC4\uB85C \uCC3E\uC544\uBCF4\uACE0 \uD55C\uAD6D \uC2DC\uAC04 \uAE30\uC900 \uACF5\uC9C0 \uC2DC\uAC01\uACFC \uAD00\uCE21 \uAE30\uB85D, \uC6D0\uBB38\uC744 \uBE44\uAD50\uD558\uC138\uC694."
  ],
  [
    "faq",
    "faq.html",
    "\uCF54\uB371\uC2A4 \uC0AC\uC6A9 \uD55C\uB3C4\uB294 \uC5B8\uC81C \uCD08\uAE30\uD654\uB418\uB098\uC694? | \uCF54\uB371\uC2A4 \uB9AC\uC14B FAQ",
    "\uB0B4 \uCF54\uB371\uC2A4 \uC0AC\uC6A9\uB7C9\uACFC \uD55C\uB3C4 \uCD08\uAE30\uD654 \uC2DC\uAC04\uC744 \uC5B4\uB514\uC11C \uD655\uC778\uD558\uB294\uC9C0 \uC54C\uC544\uBCF4\uC138\uC694. \uAC1C\uC778\uBCC4 \uAC31\uC2E0\uACFC \uD2B9\uBCC4 \uB9AC\uC14B\uC758 \uCC28\uC774, \uD2F0\uBCF4\uC758 \uC608\uACE0\uC640 \uC2E4\uC81C \uB9AC\uC14B \uAE30\uB85D\uC744 \uAD6C\uBD84\uD558\uB294 \uBC95\uC744 \uC548\uB0B4\uD569\uB2C8\uB2E4."
  ]
];
var xml = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
function metadata(page, base, events, template, tweet) {
  const [view, path, title, description] = page;
  const url = base + path;
  const schema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    url,
    name: title,
    description,
    inLanguage: "ko-KR",
    isPartOf: { "@type": "WebSite", "@id": base + "#website", name: site, alternateName: "\uCF54\uB371\uC2A4 \uB9AC\uC14B KR", url: base },
    primaryImageOfPage: { "@type": "ImageObject", url: base + "assets/seoul-day.png", width: 2079, height: 756 }
  };
  if (view === "overview") {
    schema.isBasedOn = tweet ? [source, tweet.url] : source;
    schema.relatedLink = [base + "history.html", base + "faq.html"];
  } else {
    schema.breadcrumb = { "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: site, item: base },
      { "@type": "ListItem", position: 2, name: view === "history" ? "\uB9AC\uC14B \uAE30\uB85D" : "\uC790\uC8FC \uBB3B\uB294 \uC9C8\uBB38", item: url }
    ] };
  }
  if (view === "history") {
    schema.mainEntity = {
      "@type": "Dataset",
      name: "Codex \uD2B9\uBCC4 \uB9AC\uC14B \uAE30\uB85D",
      description: historySummary(events),
      temporalCoverage: events.at(-1).date + "/" + events[0].date,
      isBasedOn: source,
      distribution: { "@type": "DataDownload", contentUrl: base + "resets.json", encodingFormat: "application/json" }
    };
  }
  if (view === "faq") {
    schema["@type"] = "FAQPage";
    schema.mainEntity = [...template.matchAll(/<summary>(.*?)<\/summary>([\s\S]*?)<\/details>/g)].map(([, name, answer]) => ({ "@type": "Question", name, acceptedAnswer: {
      "@type": "Answer",
      text: answer.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim()
    } }));
  }
  const verification = view === "overview" && base === "https://nlnh-ai.github.io/codex-reset-kr/" ? `<meta name="google-site-verification" content="W1E0BDHDhTFZg5CpUoGNjbvTJQfggH9bHPWTQalGr84" />
  <meta name="msvalidate.01" content="0789F5E325F642DFFB41F407D777E6FC">
  ` : "";
  return `${verification}<title>${xml(title)}</title>
  <meta name="description" content="${xml(description)}">
  <meta name="robots" content="index,follow,max-snippet:-1,max-image-preview:large">
  <script defer src="./visits.js"></script>
  <link rel="canonical" href="${xml(url)}">
  <link rel="alternate" type="application/rss+xml" title="Codex \uB9AC\uC14B \uC18C\uC2DD" href="${xml(base)}feed.xml">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="ko_KR">
  <meta property="og:site_name" content="${site}">
  <meta property="og:url" content="${xml(url)}">
  <meta property="og:title" content="${xml(title)}">
  <meta property="og:description" content="${xml(description)}">
  <meta property="og:image" content="${xml(base)}assets/seoul-day.png">
  <meta property="og:image:width" content="2079">
  <meta property="og:image:height" content="756">
  <meta property="og:image:alt" content="Codex Reset KR\uC758 \uC11C\uC6B8 \uD48D\uACBD">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">${JSON.stringify(schema).replaceAll("<", "\\u003c")}</script>`;
}
function record(item, full) {
  const summary = full ? `<span class="subject">${xml(item.summary)}</span>` : "";
  return `<a class="record" id="reset-${item.post}" href="${item.url}"><time datetime="${xml(item.time)}">${item.date} ${item.clock} KST</time>
    <span class="badge ${item.type}">${types[item.type]}${item.observed ? " \xB7 \uAD00\uCE21" : ""}</span>${summary}<span>\u2197</span></a>`;
}
async function buildSearch(root, base, options2 = {}) {
  const origin = new URL(base);
  if (!["https:", "http:"].includes(origin.protocol) || origin.search || origin.hash || origin.username || origin.password || !base.endsWith("/")) throw new Error("\uC0AC\uC774\uD2B8 \uC8FC\uC18C\uB97C \uD655\uC778\uD558\uC138\uC694.");
  base = origin.href;
  const write = (name, content) => writeFile2(root + "/" + name, content);
  const template = await readFile2(options2.template || "public/index.html", "utf8");
  const feed = validateFeed(options2.feed || snapshot_default);
  const stamp = localTime(feed.generated, "KST");
  const events = feed.events.map((item) => ({
    ...item,
    ...localTime(item.time, "KST"),
    url: "https://x.com/thsottiaux/status/" + item.post,
    summary: summaries_default[item.post] || types[item.type] + (item.observed ? " \uAD00\uCE21" : " \uACF5\uC9C0")
  }));
  const latest = events[0];
  let tweet = events.find((item) => !item.observed);
  const post = options2.post;
  if (valid(post) && typeof post.korean === "string" && /[가-힣]/.test(post.korean) && (!tweet || clock(post) > clock(tweet) || tweet.post === post.post)) {
    tweet = { ...post, ...localTime(post.time, "KST"), url: "https://x.com/thsottiaux/status/" + post.post };
  }
  const dates = [];
  const previous = options2.previous || root;
  const prior = async (name) => readFile2(previous + "/" + name, "utf8").catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return "";
  });
  const oldMap = await prior("sitemap.xml");
  const data = stats(events, stamp.date);
  const metrics = [
    ["\uB204\uC801 \uB9AC\uC14B", data.total + "\uD68C"],
    ["\uD3C9\uADE0 \uB9AC\uC14B \uAC04\uACA9", data.average + "\uC77C"],
    ["\uCD5C\uC7A5 \uB9AC\uC14B \uAC04\uACA9", data.longest + "\uC77C"],
    [stamp.date.slice(0, 7) + " \uB9AC\uC14B", data.month + "\uD68C"]
  ];
  for (const page of pages) {
    const [view, path] = page;
    const slots = { "page-meta": metadata(page, base, events, template, tweet), generated: stamp.label + " \uAE30\uC900" };
    if (view !== "faq") {
      const initial = JSON.stringify({ feed, post: view === "overview" && tweet?.post === post?.post ? post : void 0 }).replaceAll("<", "\\u003c");
      slots["page-meta"] += `
  <script id="initialData" type="application/json">${initial}</script>`;
    }
    let html = template.replaceAll('href="./index.html"', 'href="./"').replace(`id="${view}" class="view" hidden`, `id="${view}" class="view"`).replace(`data-view="${view}"`, `data-view="${view}" aria-current="page"`);
    if (!html.includes(`id="${view}" class="view">`)) throw new Error("\uD654\uBA74 \uC0DD\uC131 \uC2E4\uD328 " + view);
    if (view !== "faq") html = html.replace(/\s*<section id="faq"[\s\S]*?<\/section>/, "");
    if (view !== "overview") html = html.replace(/<h1 id="lastReset">([\s\S]*?)<\/h1>/, '<div id="lastReset">$1</div>');
    if (view !== "history") html = html.replace(/(<div class="title-row">)<h1>(.*?)<\/h1>/, "$1<div>$2</div>");
    if (view === "overview") {
      slots["last-date"] = types[latest.type] + (latest.observed ? " \uAD00\uCE21" : " \uACF5\uC9C0");
      slots["dashboard-context"] = "\uAC1C\uC778\uBCC4 \uD55C\uB3C4 \uAC31\uC2E0\uACFC \uBCC4\uAC1C\uB85C \uACF5\uC9C0\uB418\uB294 \uCF54\uB371\uC2A4 \uD2B9\uBCC4 \uB9AC\uC14B\uC744 \uCD94\uC801\uD569\uB2C8\uB2E4. ";
      slots.timestamp = latest.label;
      slots.metrics = metrics.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("");
      slots.recent = events.slice(0, 5).map((item) => record(item, false)).join("\n");
      html = html.replace('id="latestTime"', `id="latestTime" datetime="${xml(latest.time)}"`);
      if (tweet) {
        slots.posted = tweet.label;
        html = html.replace('id="tweetTime"', `id="tweetTime" datetime="${xml(tweet.time)}"`);
        slots.korean = xml(tweet.korean || "\uD55C\uAD6D\uC5B4 \uC694\uC57D \xB7 " + tweet.summary);
        html = html.replace('\uD2B8\uC717" hidden', '\uD2B8\uC717"').replace('id="latestSource"', `id="latestSource" href="${tweet.url}"`);
      }
    } else if (view === "history") {
      slots.summary = historySummary(events);
      slots["dashboard-link"] = ' <a href="./">\uCF54\uB371\uC2A4 \uB9AC\uC14B \uC2DC\uAC04\uACFC \uD2F0\uBCF4\uC758 \uCD5C\uC2E0 \uACF5\uC9C0 \uBCF4\uAE30</a>';
      slots.archive = events.map((item) => record(item, true)).join("\n");
    }
    const file = path || "index.html";
    const content = html.replace(/<!-- ([\w-]+) -->/g, (_, name) => slots[name] || "");
    const oldDate = oldMap.split("<loc>" + xml(base + path) + "</loc>")[1]?.match(/^<lastmod>([\d-]+)<\/lastmod>/)?.[1];
    const stable = (value) => value.replaceAll("\r\n", "\n").replace(/<span data-nosnippet>[^<]*<\/span>/g, "").replace(/"generated":"[^"]*"/g, "");
    dates.push(oldDate && stable(await prior(file)) === stable(content) ? oldDate : (/* @__PURE__ */ new Date()).toISOString().slice(0, 10));
    await write(file, content);
  }
  const urls = pages.map(([, path]) => base + path);
  const items = events.map((item) => `<item>
  <title>${item.label} \xB7 ${types[item.type]}${item.observed ? " \uAD00\uCE21" : ""}</title>
  <link>${xml(base)}history.html#reset-${item.post}</link>
  <guid isPermaLink="false">${xml(item.url)}</guid>
  <pubDate>${new Date(item.time).toUTCString()}</pubDate>
  <description>${xml(item.summary)}</description>
</item>`);
  await write("feed.xml", `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${site}</title><link>${xml(base)}</link>
<atom:link href="${xml(base)}feed.xml" rel="self" type="application/rss+xml"/>
<description>\uCF54\uB371\uC2A4 \uD2B9\uBCC4 \uB9AC\uC14B \uACF5\uC9C0\uC640 \uAD00\uCE21 \uAE30\uB85D</description><language>ko</language>
${items.join("\n")}
</channel></rss>
`);
  await write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url, i) => `<url><loc>${xml(url)}</loc><lastmod>${dates[i]}</lastmod></url>`).join("\n")}
</urlset>
`);
  await write("sitemap.txt", urls.join("\n") + "\n");
  await write("sitemap-index.xml", `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap><loc>${xml(base)}sitemap.xml</loc></sitemap>
</sitemapindex>
`);
  await write("robots.txt", `User-agent: *
Allow: /
Sitemap: ${base}sitemap.xml
`);
  await write("resets.json", JSON.stringify({
    source,
    generated: feed.generated,
    timezone: "Asia/Seoul",
    events: events.map(({ time, label, type, observed, summary, url }) => ({ time, label, type, observed, summary, url }))
  }, null, 2));
  await write("llms.txt", `# ${site}

> Codex \uC0AC\uC6A9 \uD55C\uB3C4 \uD2B9\uBCC4 \uB9AC\uC14B\uC744 \uD55C\uAD6D \uC2DC\uAC04\uC73C\uB85C \uC815\uB9AC\uD558\uB294 \uBE44\uACF5\uC2DD \uC0AC\uC774\uD2B8\uC785\uB2C8\uB2E4. \uAC1C\uBCC4 \uACC4\uC815\uC758 \uC794\uC5EC\uB7C9\uC774\uB098 \uB2E4\uC74C \uB9AC\uC14B \uC2DC\uAC01\uC740 \uC54C \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.

## \uD55C\uAD6D\uC5B4 \uC548\uB0B4
${pages.map(([, path, title, description]) => `- [${title}](${base + path}) ${description}`).join("\n")}

## \uB370\uC774\uD130
- [\uC804\uCCB4 \uAE30\uB85D](${base}resets.json) generated\uAC00 \uC790\uB8CC \uAE30\uC900 \uC2DC\uAC01\uC785\uB2C8\uB2E4. observed\uAC00 true\uC774\uBA74 \uAC8C\uC2DC \uC2DC\uAC01\uACFC \uAD00\uCE21 \uC2DC\uAC01\uC774 \uB2E4\uB97C \uC218 \uC788\uC2B5\uB2C8\uB2E4.
- [\uB9AC\uC14B \uC18C\uC2DD RSS](${base}feed.xml)
- [\uB370\uC774\uD130 \uCD9C\uCC98](${source})
`);
}

// scripts/refresh-search.js
var siteURL = "https://nlnh-ai.github.io/codex-reset-kr/";
async function publishedState(root) {
  const html = await readFile3(root + "/index.html", "utf8");
  const data = html.match(/<script id="initialData" type="application\/json">([^<]+)<\/script>/);
  const feed = data ? validateFeed(JSON.parse(data[1]).feed) : void 0;
  const post = JSON.parse(await readFile3(root + "/latest.json", "utf8"));
  if (!valid(post) || typeof post.korean !== "string" || !/[가-힣]/.test(post.korean)) throw Error("Invalid saved post");
  return { feed, post };
}
async function refreshSearch(root, request = fetch) {
  const { feed: old, post } = await publishedState(root);
  let feed = old;
  try {
    const next = await loadFeed(request);
    if (clock(next.events[0]) > Date.now() + 6e4 || old && (clock(next.events[0]) < clock(old.events[0]) || next.events.length < old.events.length)) {
      throw Error("Incomplete feed");
    }
    if (!old || JSON.stringify(next.events) !== JSON.stringify(old.events)) feed = next;
  } catch (error) {
    if (!old) throw error;
    console.warn("Keeping the last verified reset history");
  }
  await buildSearch(root, siteURL, { feed, post, template: root + "/.github/template.html" });
  console.log("Static pages ready:", feed.events.length, "resets, latest post:", post.post);
}

// scripts/cloud.js
var read = async (path) => JSON.parse(await readFile4(path, "utf8"));
var save = (path, item) => writeFile3(path, JSON.stringify(item, null, 2) + "\n");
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
if (mode === "render") await refreshSearch(".");
if (mode === "test") {
  const output = await translate("Another reset is coming tomorrow at 4pm PST.");
  if (!output.includes("\uB0B4\uC77C")) throw new Error("Translation test failed");
  console.log("OPUS-MT test passed:", output);
}
