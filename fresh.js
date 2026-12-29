// One recovery for a browser sitting on an old copy of the site.
// The purse stays. Everything else saved in this tab, and the session
// cookie, is dropped once per build. The server then clears the HTTP cache.
(function () {
  var BUILD = '20261202';
  var KEY = 'c4c-build';
  var PASS = 'c4c-fresh-pass';
  var KEEP = { walletV3: 1, walletV2: 1, casinoPurse: 1, grillTipsPending: 1, 'sheepshead-level': 1, 'sheepshead-daily': 1, 'c4c-visitor': 1, 'c4c-player-days': 1, 'c4c-nocount': 1, 'c4c-today': 1, 'c4c-stats-key': 1 };
  try {
    if (sessionStorage.getItem(PASS) === BUILD) return;
    if (localStorage.getItem(KEY) === BUILD) return;
    var dirty = localStorage.length > 0 || sessionStorage.length > 0 || document.cookie.length > 0;
    if (!dirty) {
      localStorage.setItem(KEY, BUILD);
      return;
    }
    var saved = {};
    var i;
    for (i = 0; i < localStorage.length; i += 1) {
      var name = localStorage.key(i);
      if (KEEP[name]) saved[name] = localStorage.getItem(name);
    }
    localStorage.clear();
    sessionStorage.clear();
    Object.keys(saved).forEach(function (kept) {
      localStorage.setItem(kept, saved[kept]);
    });
    localStorage.setItem(KEY, BUILD);
    sessionStorage.setItem(PASS, BUILD);
    document.cookie.split(';').forEach(function (part) {
      var cookieName = part.split('=')[0].trim();
      if (!cookieName) return;
      document.cookie = cookieName + '=; Path=/; Max-Age=0; SameSite=Lax';
    });
  } catch (_) {
    return;
  }
  var next = location.pathname + location.search + location.hash;
  location.replace('/api/fresh?next=' + encodeURIComponent(next));
})();
