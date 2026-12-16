/* Rest-over alerts while the app is in the background.
   A web app can't make a sound once you switch away, so when a rest timer starts this asks a small server to send
   a notification to this phone at the moment the rest ends. Nothing about the workout is sent: only this phone's
   push address and the end time. Works for the Home Screen app on iPhone (iOS 16.4+) and in Chrome on Android. */
(function () {
  var SERVER = 'https://rest-push.elliot-kindler.workers.dev';
  var top = window;
  try { if (window.top && window.top.location.origin === location.origin) top = window.top; } catch (e) {}
  var N = top.Notification;
  // Say once per visit, during a rest, why no alert will come when you switch apps (permission is per web address,
  // so moving the app to a new address turns alerts off until they are allowed again there)
  var hinted = false;
  function hint(text) {
    if (hinted || typeof showBanner !== 'function') return;
    var st = window.state;
    if (!st || !st.restEndMs || st.locked || st.sandbox || st.restEndMs - Date.now() < 5000) return;
    hinted = true;
    showBanner('warn', text);
  }
  if (!('serviceWorker' in navigator) || !top.PushManager || !N) {
    setInterval(function () { hint('Rest alerts in other apps need the Home Screen app: in Safari tap Share > Add to Home Screen, open it from there, then tap the bell in the rest bar.'); }, 1000);
    return;
  }

  var sub = null;        // this phone's push subscription, once allowed
  var sent = null;       // end time the server currently holds for this phone
  var busy = false;

  function keyBytes(b64) {
    var s = atob(b64.replace(/-/g, '+').replace(/_/g, '/')), a = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a;
  }
  function sameKey(buf, bytes) {
    if (!buf) return false;
    var a = new Uint8Array(buf);
    if (a.length !== bytes.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== bytes[i]) return false;
    return true;
  }
  function post(path, body) {
    return fetch(SERVER + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true });
  }

  // Subscribe (or reuse the subscription) once notifications are allowed
  function connect() {
    if (N.permission !== 'granted') return Promise.resolve(null);
    return Promise.all([navigator.serviceWorker.ready, fetch(SERVER + '/key').then(function (r) { return r.json(); })]).then(function (v) {
      var reg = v[0], key = keyBytes(v[1].key);
      return reg.pushManager.getSubscription().then(function (cur) {
        if (cur && sameKey(cur.options && cur.options.applicationServerKey, key)) return cur;
        var fresh = function () { return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); };
        return cur ? cur.unsubscribe().then(fresh) : fresh();
      });
    }).then(function (s) { sub = s; return s; }).catch(function () { return null; });
  }

  // Keep the server's alert in step with the rest timer on screen
  function sync() {
    if (!sub || busy) return;
    var st = window.state, now = Date.now();
    var end = st && st.restEndMs && !st.locked ? st.restEndMs : null;
    var want = end && end - now > 3000 ? end : null;
    // App is open as the rest ends: it chimes itself, so call off the notification
    if (end && sent === end && end - now <= 2500 && end - now > -1000 && document.visibilityState === 'visible') want = null;
    else if (end && sent === end) want = end;
    if (want === sent) return;
    busy = true;
    var done = function () { busy = false; };
    if (want) post('/schedule', { endpoint: sub.endpoint, at: want }).then(function (r) { if (r.ok) sent = want; }).then(done, done);
    else post('/cancel', { endpoint: sub.endpoint }).then(function (r) { if (r.ok) sent = null; }).then(done, done);
  }

  // One-time "allow" button in the rest bar (permission has to be asked from a tap)
  function button() {
    var row = document.querySelector('#restDock .rest-btns');
    if (!row) return;
    var b = document.getElementById('pushAsk');
    if (N.permission !== 'default') { if (b) b.remove(); return; }
    if (b) return;
    b = document.createElement('button');
    b.id = 'pushAsk';
    b.className = 'rest-btn';
    b.textContent = '\uD83D\uDD14';
    b.setAttribute('aria-label', 'Alert me when rest ends, even in another app');
    b.onclick = function () {
      Promise.resolve(N.requestPermission()).then(function (p) {
        button();
        if (p !== 'granted') return;
        connect().then(function (s) {
          if (typeof showBanner === 'function') showBanner(s ? 'ok' : 'warn', s ? 'Rest alerts are on: you get a notification when rest ends, even in another app.' : 'Could not turn on rest alerts. Check your signal and tap the bell again.');
          sync();
        });
      });
    };
    row.insertBefore(b, row.firstChild);
  }

  connect().then(sync);
  setInterval(function () { button(); if (N.permission === 'default') hint('Rest alerts are off on this phone. Tap the bell in the rest bar and Allow to get a notification when rest ends, even in another app.'); else if (N.permission === 'denied') hint('Notifications are blocked, so no rest alert comes while you are in another app. Turn them on in iPhone Settings > Notifications > Workouts.'); if (!sub && N.permission === 'granted' && !busy) { busy = true; connect().then(function () { busy = false; }); } sync(); }, 500);
  document.addEventListener('visibilitychange', sync);
})();
