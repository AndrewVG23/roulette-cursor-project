// Counts readers of the rules, odds and games pages. Readers are kept apart from
// players: each browser counts once per page per day, and only totals are sent.
(function () {
  'use strict';

  const PAGES = { games: 'games', 'sheepshead-rules': 'sheepshead', 'craps-rules': 'craps', 'roulette-odds': 'roulette' };
  const pageOf = (path) => PAGES[path.split('/')[1].replace(/\.html$/, '')];
  const PAGE = pageOf(location.pathname);
  if (!PAGE || navigator.webdriver) return;

  // Same list as wallet.js. tests/guide.test.mjs fails if they differ.
  const REFERRERS = [
    ['google', /(^|\.)google\./], ['bing', /(^|\.)bing\.com$/], ['duckduckgo', /(^|\.)duckduckgo\.com$/],
    ['yahoo', /(^|\.)yahoo\./], ['facebook', /(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/],
    ['instagram', /(^|\.)instagram\.com$/], ['threads', /(^|\.)threads\.(net|com)$/],
    ['reddit', /(^|\.)(reddit\.com|redd\.it)$|^com\.reddit\./], ['x', /(^|\.)(twitter\.com|x\.com|t\.co)$/],
    ['tiktok', /(^|\.)tiktok\.com$/], ['youtube', /(^|\.)(youtube\.com|youtu\.be)$/],
    ['discord', /(^|\.)(discord\.com|discordapp\.com)$/], ['whatsapp', /(^|\.)(whatsapp\.com|wa\.me)$/],
    ['linkedin', /(^|\.)(linkedin\.com|lnkd\.in)$/], ['pinterest', /(^|\.)(pinterest\.[a-z.]+|pin\.it)$/]
  ];

  function source() {
    const params = new URLSearchParams(location.search);
    const tag = (params.get('via') || params.get('utm_source') || '').toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20);
    if (tag) return `tag-${tag}`;
    let host = '';
    try { host = new URL(document.referrer).hostname; } catch (_) { /* no referrer */ }
    if (host === location.hostname) return ''; // came from another page here
    if (!host) return params.has('fbclid') ? 'facebook' : 'direct';
    const known = REFERRERS.find(([, pattern]) => pattern.test(host));
    return known ? known[0] : 'other';
  }

  // Shares wallet.js's record of what this browser has already counted today.
  function count(kinds) {
    try {
      if (localStorage.getItem('c4c-nocount')) return;
      const now = new Date();
      const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem('c4c-today')); } catch (_) { /* start over */ }
      if (!saved || saved.day !== day || !Array.isArray(saved.done)) saved = { day, done: [] };
      const unseen = kinds.filter((kind) => !saved.done.includes(kind));
      if (!unseen.length) return;
      saved.done.push(...unseen);
      localStorage.setItem('c4c-today', JSON.stringify(saved));
      fetch('/api/insight', {
        method: 'POST',
        credentials: 'same-origin',
        keepalive: true,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kinds: unseen, day })
      }).catch(() => {});
    } catch (_) { /* private mode: not counted */ }
  }

  const from = source();
  count(from ? [`read_${PAGE}`, `readfrom_${from}`] : [`read_${PAGE}`]);

  // Following a link to a game, whether it opens here or in a new tab.
  function onFollow(event) {
    const link = event.target.closest?.('a[href]');
    if (!link || event.button > 1 || link.origin !== location.origin) return;
    if (pageOf(link.pathname) || /^\/privacy/.test(link.pathname)) return;
    count([`go_${PAGE}`]);
  }
  addEventListener('click', onFollow);
  addEventListener('auxclick', onFollow);
})();
