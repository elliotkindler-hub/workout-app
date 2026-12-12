# Rules for AI agents (Claude and Antigravity)

> **Start with the shared hub:** `elliotkindler-hub/builds-hub` (`AGENTS.md`, `PROJECTS.md`, `BACKLOG.md`). It holds the rules, roles (Claude main; Antigravity and Codex reviewers) and workflow shared by Claude, Antigravity and Codex. Pull it and this repo before working; update `HANDOFF.md` and push before you stop.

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

## Services in use (all free tiers)

Elliot wants every build to use these where they help. Never commit their secret keys; public keys only.

- **Sentry** (project `workout-app`, org `elliot-kindler`): error monitoring via the loader script in every page's
  `<head>` (added by `tools/build.py` as `SENTRY_TAG`). Keep it on any new page. The loader key is public.
- **Multi-user beta = LiftLogger** (private repo `elliotkindler-hub/liftlogger`): live on Cloudflare Workers + D1 with
  passkey sign-in (`liftlogger.elliot-kindler.workers.dev`, staging `liftlogger-staging...`). It does not use Supabase.
  A Supabase project `workout-beta` exists (org "Elliot Kindler") but is unused unless Elliot decides to move the beta.
  Do not move this personal app off the Google Sheet; the Sheet stays the only data store here (rule 6).
- **Google Search Console + Bing Webmaster Tools**: elliotkindler.com is verified in both. Ship a `sitemap.xml`
  for the personal site and submit it in both.
- **Cloudflare Web Analytics**: on for elliotkindler.com (automatic, no script needed).
- **UptimeRobot**: monitors elliotkindler.com; add each new public app URL.
- **Cloudflare Workers Cron Triggers + D1**: preferred for scheduled jobs and small databases in Elliot's other apps
  (for example the finance app's month-end lock and once-a-day RentCast check).
- If another free service would clearly improve a build, suggest it to Elliot rather than adding a paid one.
