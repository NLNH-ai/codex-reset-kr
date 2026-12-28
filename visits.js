(() => {
  if (location.origin !== 'https://nlnh-ai.github.io' || !location.pathname.startsWith('/codex-reset-kr/')
      || navigator.doNotTrack === '1' || navigator.globalPrivacyControl || navigator.webdriver) return;
  const id = 'G-NQMSY6SVMV';
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  gtag('js', new Date());
  gtag('config', id, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    cookie_path: '/codex-reset-kr/',
    cookie_prefix: 'crkr',
    page_location: location.origin + location.pathname,
    page_referrer: document.referrer ? new URL(document.referrer).origin : '',
  });
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
  document.head.append(script);
})();
