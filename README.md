# Onward

A resolution and daily planning app built with Next.js, TypeScript, Dexie (IndexedDB), and Supabase. It supports Google sign-in and private account sync when configured, with a device-only fallback when Supabase is not connected.

## Run

```sh
npm install
npm run dev
```

Open http://localhost:3001. With account mode configured, sign in at `/login`; the device-only planner remains at `/local`. New workspaces start empty. The first-use walkthrough introduces the main screens. Built-in sample records from older versions are removed while personal records are preserved.

## Production / installable PWA

```sh
npm run build
npm start
```

Deploy to a host that supports the Next.js runtime. The build generates a service worker for public assets and an account-neutral offline shell. Open the deployed app online once before using it offline. Chrome supports installing from its menu; on iPhone use Safari → Share → Add to Home Screen. Localhost is treated as a secure origin for desktop testing; a phone opening a LAN HTTP address will not get full PWA support.

`npm start` runs the Next.js server. Set `PORT` to change its default port (3001). See [Supabase setup](SUPABASE_SETUP.md) for environment variables, the database migration, Google OAuth, and local-data import.

For GitHub → Cloudflare Workers deployment, follow [DEPLOYMENT.md](DEPLOYMENT.md). Run `npm run cf:build` to build with OpenNext, `npm run cf:check` for a deployment dry run, and `npm run cf:preview -- --port 3001` for a local Workers preview.

## Included

- Dedicated yearly Resolutions, 90-day plans, weekly Goals, Today, Calendar, and Review screens.
- Editable 90-day SDE-2 career program with three phases, weekly hours and routine, topic learning stages, and revision dates 1, 3, 7, 14 and 30 days after learning. Optional resolution → 90-day plan → weekly goal → daily task links. The supplied program is added once per workspace, with an editable start date.
- Tasks with optional goal connections, priority, category, date, planned/actual time, completion, and learning notes.
- Optional connection inheritance from tasks → weekly goals → resolutions.
- Calendar month/week/day views and a daily timeline; overlapping plans produce a warning. Export scheduled tasks as an ICS calendar with optional calendar-app reminders.
- Selected-day habits and daily completion history.
- Weekly completion reports, pending work, manual time summaries, reflections, learning notes, and revision carryover.
- Downloadable weekly PNG cards and native file sharing where supported. Private details are excluded by default.
- Replayable walkthrough, dark mode, in-app reminders, JSON backups and validated restore, deletion undo.
- Offline app shell and install manifest.
- Google sign-in, private account records, cross-device sync, offline queues, conflict handling, and local-plan import when Supabase is configured.

## Important behavior

In device-only mode, data belongs to this browser and origin. In account mode, records sync to Supabase and each account has a separate local cache. Export backups regularly, especially before clearing browser data or changing your deployment URL. Restore replaces the current workspace after confirmation. Browser storage is not an encrypted vault.

Task completion and actual time are separate. Actual time is manually entered; the application never measures device usage or treats unrecorded time as wasted. Intervals must be within one day. Weekly reports count completion by the local completion date, while time totals use the activity's scheduled date. Weeks begin Monday. Goal achievement is explicitly confirmed by the user, not inferred from task counts. Report images reflect live records and can change if historical records are edited.

Reminders are checked while the app is open; reliable closed-app push notifications require additional infrastructure. Sharing opens the device share sheet when file sharing is supported, otherwise it downloads a PNG. It never posts automatically to social networks.

## Verify

```sh
npm run typecheck
npm run test:unit
npm run build
npx playwright install chromium
npm test
# Include offline checks against the production build:
ONWARD_PRODUCTION_TEST=1 npm test
```

The browser tests cover linking, completion persistence, learning and revision, manual time, report image export, backup restoration, time validation, and mobile layouts.

The interface distinguishes local saving from account sync. Wait for “Saved on this device” in local mode or “Synced to your account” in account mode before expecting the latest changes elsewhere. Offline edits upload while the app is open after reconnection. The browser warns before leaving with unfinished local writes when supported.
