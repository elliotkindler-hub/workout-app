/* Stand-in for Apps Script's google.script.run.
   Calls the Apps Script web app over HTTPS. The web app URL and key are not in
   this public code: they are saved on the phone from the one-time setup code. */
// Face ID lock (lock.js) lives in the app shell: a page opened on its own goes through the shell so it can't skip the lock.
(function () {
  try {
    if (window.top === window.self && localStorage.getItem('wa_lock_v1') && !/\/(index\.html)?$/.test(location.pathname)) {
      document.documentElement.style.display = 'none'; // nothing shows while it redirects
      window.waRedirecting = true; // the page's scripts still run until it leaves: nothing may be fetched
      location.replace('./');
    }
  } catch (e) {}
})();
(function () {
  var CFG_KEY = 'wa_cfg_v1';

  function getConfig() {
    try { return JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); } catch (e) { return null; }
  }

  function setConfig(cfg) {
    localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
  }

  function clearConfig() {
    try { localStorage.removeItem(CFG_KEY); } catch (e) {}
  }

  // Setup code = base64 of {"u": web app URL, "k": key}
  function parseSetupCode(code) {
    var raw = String(code || '').trim().replace(/\s+/g, '');
    var obj = JSON.parse(atob(raw));
    if (!obj || !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(obj.u) || !/^[a-f0-9]{32,}$/.test(obj.k)) {
      throw new Error('That setup code is not valid.');
    }
    return { u: obj.u, k: obj.k };
  }

  var REQUEST_TIMEOUT_MS = 25000;

  function call(fn, args) {
    if (window.waRedirecting) return new Promise(function () {});
    var cfg = getConfig();
    if (!cfg || !cfg.u || !cfg.k) return Promise.reject(new Error('App is not set up yet.'));
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, REQUEST_TIMEOUT_MS) : null;
    function clearTimer() { if (timer !== null) { clearTimeout(timer); timer = null; } }
    var opts = {
      method: 'POST',
      redirect: 'follow',
      // text/plain keeps this a "simple" request, so the browser skips the CORS preflight Apps Script can't answer.
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ fn: fn, args: args || [], key: cfg.k })
    };
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(cfg.u, opts).then(function (r) {
      if (!r.ok) throw new Error('Server error ' + r.status);
      return r.json();
    }).then(function (j) {
      clearTimer();
      if (!j || j.ok !== true) throw new Error((j && (j.error || j.status)) || 'Unexpected response');
      return j.result;
    }, function (err) {
      clearTimer();
      if (err && err.name === 'AbortError') {
        throw new Error('Request timed out — check your signal and try again.');
      }
      throw err;
    });
  }

  function runner(onOk, onFail) {
    return new Proxy({}, {
      get: function (_, name) {
        if (name === 'withSuccessHandler') return function (f) { return runner(f, onFail); };
        if (name === 'withFailureHandler') return function (f) { return runner(onOk, f); };
        if (name === 'withUserObject') return function () { return runner(onOk, onFail); };
        if (typeof name !== 'string' || name === 'then') return undefined;
        return function () {
          var args = Array.prototype.slice.call(arguments);
          call(name, args).then(
            function (res) { if (onOk) onOk(res); },
            function (err) { if (onFail) onFail(err); else console.error(err); }
          );
        };
      }
    });
  }

  window.waConfig = { get: getConfig, set: setConfig, clear: clearConfig, parse: parseSetupCode };
  window.waCall = call;
  window.google = window.google || {};
  window.google.script = window.google.script || {};
  window.google.script.run = runner(null, null);
})();
