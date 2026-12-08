# Rules for AI agents (Claude and Antigravity)

This is the public app repo. The full working agreement, backlog and change log are in the private repo
**elliotkindler-hub/workout-tracker** (`AGENTS.md`, `BACKLOG.md`, `CHANGELOG.md`). Read those first.

Rules that matter here:

1. **This repo is public.** Never commit the web app URL, the API key, a Sheet ID, an email address, or personal
   data (weights, age, health). The app gets the URL and key from a setup code saved on the phone.
2. `logger.html` and `progress.html` are generated. Edit `tools/src/` and run `python3 tools/build.py`.
   Keep `tools/src/` in step with the Apps Script pages (`Index.html`, `Progress*.html`).
3. When you change cached files, bump `CACHE` in `sw.js` so phones pick up the update.
4. Test before pushing: the end-to-end test lives in the private repo (`tests/app.test.js`).
5. Log every change in the private repo's `CHANGELOG.md`.
6. **The Google Sheet is the only data store.** Anything the app changes must reach the Sheet; the phone keeps only
   caches and an unsent queue that uploads on its own. Goals and targets come from the server, never hardcoded here.
