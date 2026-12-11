#!/usr/bin/env python3
"""Builds logger.html and progress.html from the Apps Script page sources in tools/src/.

The Apps Script pages call the server through google.script.run. Here they load
api.js first, which provides a stand-in google.script.run that calls the Apps
Script web app over HTTPS with the key saved on the device.

Run from the repo root:  python3 tools/build.py
"""
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "tools" / "src"

API_TAG = '<script src="api.js"></script>'
SENTRY_TAG = '<script src="https://js.sentry-cdn.com/89ad4d79b25357a565ca0110797208a1.min.js" crossorigin="anonymous"></script>'

# Rest-over notifications while the app is in the background (push.js; only in this phone app, not the Apps Script page)
PUSH_TAG = '<script src="push.js"></script>'

FRAGMENT_LOADER = """
<script>
/* Warm-up, cool-down and rest-day cards come from the Workout Tracker sheet.
   Show the last copy saved on this phone right away (works offline), then refresh it for next launch. */
(function () {
  var CK = 'wa_frag_v1';
  function inject(html) {
    if (!html) return;
    var box = document.createElement('div');
    box.innerHTML = html;
    Array.prototype.slice.call(box.childNodes).forEach(function (n) {
      if (n.tagName === 'SCRIPT') {
        var s = document.createElement('script');
        s.textContent = n.textContent;
        document.body.appendChild(s);
      } else {
        document.body.appendChild(n);
      }
    });
    try { if (typeof renderAll === 'function') renderAll(); } catch (e) {}
  }
  var cached = null;
  try { cached = localStorage.getItem(CK); } catch (e) {}
  if (cached) inject(cached);
  if (window.waCall) {
    window.waCall('getAppFragments', []).then(function (r) {
      var h = (r && r.logger) || '';
      if (!h) return;
      try { localStorage.setItem(CK, h); } catch (e) {}
      if (!cached) inject(h);
    }, function () {});
  }
})();
</script>
"""


def add_api_tag(s):
    charset = '<meta charset="utf-8" />'
    assert charset in s, "charset meta not found"
    return s.replace(charset, charset + "\n  " + SENTRY_TAG + "\n  " + API_TAG, 1)


def build_logger():
    s = (SRC / "Index.html").read_text(encoding="utf-8")
    # Apps Script wraps the page in a second document; keep the inner one.
    inner_start = s.index("<!DOCTYPE html>", 10)
    s = s[inner_start:]
    end = s.index("</html>") + len("</html>")
    s = s[:end]
    s = add_api_tag(s)
    s = s.replace("</body>", FRAGMENT_LOADER + PUSH_TAG + "\n</body>", 1)
    (ROOT / "logger.html").write_text(s, encoding="utf-8")
    return len(s)


def build_progress():
    s = (SRC / "Progress.html").read_text(encoding="utf-8")

    def include(m):
        return (SRC / (m.group(1) + ".html")).read_text(encoding="utf-8")

    s = re.sub(r"<\?!=\s*HtmlService\.createHtmlOutputFromFile\('([A-Za-z]+)'\)\.getContent\(\);\s*\?>", include, s)
    assert "<?" not in s, "unresolved template tag"
    s = add_api_tag(s)
    (ROOT / "progress.html").write_text(s, encoding="utf-8")
    return len(s)


if __name__ == "__main__":
    print("logger.html", build_logger())
    print("progress.html", build_progress())
