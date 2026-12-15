/* Face ID lock for the app shell (index.html). Optional, turned on in Settings.
   Uses a passkey on this phone only as a gate: opening the app (or coming back after a minute away) asks for
   Face ID / Touch ID / the phone passcode before anything shows. Nothing leaves the phone. If Face ID can't be used,
   "Reset this app" removes the saved setup code and the lock, so the setup code is needed again. */
(function () {
  var KEY = 'wa_lock_v1';
  var RELOCK_MS = 60000;
  var hiddenAt = 0;
  var unlocked = false;
  var busy = false;

  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function save(v) { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch (e) {} }
  function supported() { return !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext); }
  function rand(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return a; }
  function b64(buf) { var s = ''; new Uint8Array(buf).forEach(function (c) { s += String.fromCharCode(c); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var r = atob(s), a = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) a[i] = r.charCodeAt(i); return a; }

  var css = document.createElement('style');
  css.textContent = '#lock{position:fixed;inset:0;z-index:2147483000;background:#0b0e14;display:none;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;text-align:center;color:#e8ecf3;font:16px -apple-system,system-ui,sans-serif}' +
    'html.locked #lock{display:flex}html.locked body>*:not(#lock){visibility:hidden}' +
    '#lock h1{font-size:22px;margin:0}#lock p{margin:0;color:#9aa4b2;max-width:320px}' +
    '#lock button{font:inherit;font-weight:700;border:0;border-radius:14px;padding:14px 22px;min-width:240px;background:#3b9eff;color:#fff}' +
    '#lock button.ghost{background:transparent;color:#9aa4b2;font-weight:500}';
  document.head.appendChild(css);
  // Cover the page before it paints when the lock is on
  if (load()) document.documentElement.classList.add('locked');

  function el() {
    var d = document.getElementById('lock');
    if (d) return d;
    d = document.createElement('div');
    d.id = 'lock';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-label', 'Locked');
    d.innerHTML = '<h1>Workouts is locked</h1><p id="lockMsg">Unlock with Face ID to see your data.</p>' +
      '<button id="lockGo">Unlock with Face ID</button><button class="ghost" id="lockReset">Can\'t use Face ID? Reset this app</button>';
    document.body.appendChild(d);
    d.querySelector('#lockGo').addEventListener('click', function () { unlock(); });
    d.querySelector('#lockReset').addEventListener('click', function () {
      if (!window.confirmReset) { window.confirmReset = true; d.querySelector('#lockMsg').textContent = 'Reset removes the setup code from this phone. Your Sheet is not touched. Tap again to reset.'; return; }
      try { localStorage.removeItem('wa_cfg_v1'); } catch (e) {}
      save(null);
      location.reload();
    });
    return d;
  }

  function lock() {
    if (!load()) return;
    unlocked = false;
    el();
    document.documentElement.classList.add('locked');
  }

  function unlock() {
    var cfg = load();
    if (!cfg) { document.documentElement.classList.remove('locked'); unlocked = true; return Promise.resolve(true); }
    if (busy) return Promise.resolve(false);
    busy = true;
    var msg = el().querySelector('#lockMsg');
    return navigator.credentials.get({ publicKey: {
      challenge: rand(32), rpId: location.hostname, timeout: 60000, userVerification: 'required',
      allowCredentials: [{ type: 'public-key', id: unb64(cfg.id) }]
    } }).then(function (c) {
      busy = false;
      if (!c) throw new Error('none');
      unlocked = true;
      window.confirmReset = false;
      document.documentElement.classList.remove('locked');
      return true;
    }, function () {
      busy = false;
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
      unlocked = true;
      return true;
    });
  }

  function disable() {
    // Turning the lock off needs Face ID too
    return unlock().then(function (ok) { if (ok) save(null); return ok; });
  }

  document.addEventListener('visibilitychange', function () {
    if (!load()) return;
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      document.documentElement.classList.add('locked'); // app switcher shows the lock screen, not your data
    } else if (unlocked && hiddenAt && Date.now() - hiddenAt < RELOCK_MS) {
      document.documentElement.classList.remove('locked');
    } else {
      lock();
      unlock();
    }
  });

  window.waLock = { enabled: function () { return !!load(); }, supported: supported, enable: enable, disable: disable, unlock: unlock };

  if (load()) {
    var start = function () { lock(); unlock(); };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  } else {
    unlocked = true;
  }
})();
