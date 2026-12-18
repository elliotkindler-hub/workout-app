/* Face ID lock for the app shell (index.html). Optional, turned on in Settings.
   Uses a passkey on this phone only as a gate: opening the app (or coming back to it) asks for
   Face ID / Touch ID / the phone passcode before anything shows. One unlock lasts 6 hours (Elliot, 2026-12-17), even if
   the app is closed and reopened; after that the next open asks again. Nothing leaves the phone. If Face ID can't be used,
   "Reset this app" removes everything this app saved on the phone (setup code, cached data, admin link, lock), so the
   setup code is needed again. Finished workouts that never reached the Sheet are kept until they upload; a workout still
   in progress is not (the message says so). */
(function () {
  var KEY = 'wa_lock_v1';
  var UNLOCK_KEY = 'wa_lock_until'; // when the last Face ID unlock runs out (ms)
  var WINDOW_MS = 6 * 3600 * 1000;   // one unlock is good for 6 hours
  var unlocked = false;
  var busy = null; // the Face ID request in progress, if any

  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function save(v) { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch (e) {} }
  function fresh() {
    try { var t = +localStorage.getItem(UNLOCK_KEY), now = Date.now(); return t > now && t - now <= WINDOW_MS; } catch (e) { return false; }
  }
  function stamp(on) { try { if (on) localStorage.setItem(UNLOCK_KEY, String(Date.now() + WINDOW_MS)); else localStorage.removeItem(UNLOCK_KEY); } catch (e) {} }
  function supported() { return !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext); }
  function rand(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return a; }
  function b64(buf) { var s = ''; new Uint8Array(buf).forEach(function (c) { s += String.fromCharCode(c); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var r = atob(s), a = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) a[i] = r.charCodeAt(i); return a; }

  // Everything the app keeps on the phone, except sets still waiting to reach the Sheet (KEEP): without Face ID, Reset
  // must not leave workout data, body data or the admin link behind for the pages to show.
  var KEEP = ['elliot_workout_pending_v1', 'wa_pins_pending_v1'];
  function wipe() {
    try {
      Object.keys(localStorage).forEach(function (k) { if (KEEP.indexOf(k) < 0) localStorage.removeItem(k); });
    } catch (e) {}
  }
  // A workout in progress; a finished one waiting to upload also leaves its draft behind, but that one is kept (KEEP)
  function draft() {
    try {
      var d = JSON.parse(localStorage.getItem('elliot_workout_draft_v1') || 'null');
      var queue = [].concat(JSON.parse(localStorage.getItem(KEEP[0]) || 'null') || []);
      return !!(d && d.sets && d.sets.length) && !queue.some(function (q) { return q.sessionNumber != null && q.sessionNumber === d.sessionNumber; });
    } catch (e) { return false; }
  }
  function unsent() { try { return KEEP.some(function (k) { var v = localStorage.getItem(k); return v && v !== '[]' && v !== '{}' && v !== 'null'; }); } catch (e) { return false; } }

  var css = document.createElement('style');
  css.textContent = '#lock{position:fixed;inset:0;z-index:2147483000;background:#0b0e14;display:none;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;text-align:center;color:#e8ecf3;font:16px -apple-system,system-ui,sans-serif}' +
    'html.locked #lock{display:flex}html.locked body>*:not(#lock):not(#frames){visibility:hidden}' +
    '#lock h1{font-size:22px;margin:0}#lock p{margin:0;color:#9aa4b2;max-width:320px}' +
    '#lock button{font:inherit;font-weight:700;border:0;border-radius:14px;padding:14px 22px;min-width:240px;background:#3b9eff;color:#fff}' +
    '#lock button.ghost{background:transparent;color:#9aa4b2;font-weight:500}';
  document.head.appendChild(css);
  // Cover the page before it paints when the lock is on. The pages (#frames) stay visible under the cover: hiding
  // them on iPhone left the logger's rest timer frozen after unlocking (2026-12-17); the cover alone hides them.
  if (load() && !fresh()) document.documentElement.classList.add('locked');

  function el() {
    var d = document.getElementById('lock');
    if (d) return d;
    d = document.createElement('div');
    d.id = 'lock';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-label', 'Locked');
    d.setAttribute('aria-modal', 'true');
    d.innerHTML = '<h1>Workouts is locked</h1><p id="lockMsg">Unlock with Face ID to see your data.</p>' +
      '<button id="lockGo">Unlock with Face ID</button><button class="ghost" id="lockReset">Can\'t use Face ID? Reset this app</button>';
    document.body.appendChild(d);
    d.querySelector('#lockGo').addEventListener('click', function () { unlock(true); });
    d.querySelector('#lockReset').addEventListener('click', function () {
      if (!window.confirmReset) { window.confirmReset = true; d.querySelector('#lockMsg').textContent = 'Reset removes the setup code and saved data from this phone. Your Sheet is not touched.' + (unsent() ? ' Changes that have not uploaded yet are kept and sent after you set it up again.' : '') + (draft() ? ' The unfinished workout on this phone will be lost.' : '') + ' Tap again to reset.'; return; }
      wipe();
      location.reload();
    });
    return d;
  }

  // The pages stay visible under the cover, so they are also made inert and hidden from screen readers (review 2026-12-18)
  function cover(on) {
    document.documentElement.classList[on ? 'add' : 'remove']('locked');
    var f = document.getElementById('frames');
    if (!f) return;
    f.inert = on;
    if (on) f.setAttribute('aria-hidden', 'true'); else f.removeAttribute('aria-hidden');
  }

  function lock() {
    if (!load()) return;
    unlocked = false;
    window.confirmReset = false;
    el();
    cover(true);
  }

  // The app starts loading only after the first unlock (index.html waits on ready)
  var waiting = [];
  // Tell the pages they are back on screen so their clocks restart (rest timer)
  function resume() {
    try {
      Array.prototype.forEach.call(document.querySelectorAll('iframe'), function (f) {
        try { if (f.contentWindow) f.contentWindow.postMessage({ type: 'wa_resume' }, location.origin); } catch (e) {}
      });
    } catch (e) {}
  }
  function uncover() { cover(false); resume(); }
  function opened() {
    unlocked = true;
    // Still in the background: stay covered, the visibilitychange handler uncovers it
    if (document.visibilityState !== 'hidden') uncover();
    waiting.splice(0).forEach(function (fn) { fn(); });
  }
  function ready(fn) { if (unlocked) fn(); else waiting.push(fn); }

  // again: the button was tapped, so a request that got stuck (it can hang for a minute) is dropped and asked anew
  function unlock(again) {
    window.confirmReset = false;
    var cfg = load();
    if (!cfg) { opened(); return Promise.resolve(true); }
    if (busy && !again) return Promise.resolve(false);
    if (busy) busy.abort();
    var mine = busy = new AbortController();
    var msg = el().querySelector('#lockMsg');
    // Bad saved data or no passkey support throws right away: say so instead of getting stuck
    return new Promise(function (done) { done(navigator.credentials.get({ signal: mine.signal, publicKey: {
      challenge: rand(32), rpId: location.hostname, timeout: 60000, userVerification: 'required',
      allowCredentials: [{ type: 'public-key', id: unb64(cfg.id) }]
    } })); }).then(function (c) {
      if (busy === mine) busy = null;
      if (!c) throw new Error('none');
      stamp(true);
      opened();
      return true;
    }, function () {
      if (busy !== mine) return false; // replaced by a newer request
      busy = null;
      msg.textContent = 'Face ID didn\'t unlock. Tap to try again.';
      return false;
    });
  }

  function enable() {
    if (!supported()) return Promise.reject(new Error('Face ID lock needs Safari on iPhone (iOS 16 or later).'));
    return navigator.credentials.create({ publicKey: {
      rp: { name: 'Workouts', id: location.hostname },
      user: { id: rand(16), name: 'Workouts', displayName: 'Workouts' },
      challenge: rand(32),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60000
    } }).then(function (c) {
      if (!c) throw new Error('Face ID was not set up.');
      save({ id: b64(c.rawId), on: new Date().toISOString() });
      stamp(true);
      unlocked = true;
      return true;
    });
  }

  function disable() {
    // Turning the lock off needs Face ID too
    return unlock(true).then(function (ok) { if (ok) { save(null); stamp(false); } return ok; });
  }

  document.addEventListener('visibilitychange', function () {
    if (!load()) return;
    if (document.visibilityState === 'hidden') {
      if (document.body) el(); // the cover must exist: the pages under it stay visible
      cover(true); // app switcher shows the lock screen, not your data
    } else if (fresh()) {
      opened();
    } else {
      lock();
      unlock();
    }
  });

  window.waLock = { enabled: function () { return !!load(); }, supported: supported, enable: enable, disable: disable, unlock: unlock, ready: ready };

  if (load() && !fresh()) {
    var start = function () { lock(); unlock(); };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  } else {
    unlocked = true;
  }
})();
