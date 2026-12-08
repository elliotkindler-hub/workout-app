# workout-app

Elliot's workout logger and progress dashboards as one installable iPhone web app.

- **Log** tab: the workout logger (rest timer, warm-up and cool-down timers, lock and unlock, sandbox).
- **Progress** tab: monthly and all-time dashboards and the coach card.
- Data lives in the ElliotWorkoutTracker Google Sheet. The app talks to it through the Apps Script web app.

## How it fits together

- `index.html`: app shell with the tab bar and the one-time setup screen.
- `logger.html`, `progress.html`: built from the Apps Script pages in `tools/src/` by `python3 tools/build.py`.
- `api.js`: stands in for Apps Script's `google.script.run` and sends each call to the web app with the key.
- `sw.js`: keeps the app's files on the phone so it opens offline.

The web app URL and key are not in this public repo. They're saved on the phone from a setup code
created by `setupAppApiKey()` in Apps Script. To revoke access, delete `APP_API_KEY` in the Apps Script
project's Script Properties and run `setupAppApiKey()` again for a new code.

## Install on iPhone

Open the site in Safari, tap Share, then **Add to Home Screen**. Open the new icon and paste the setup code.
