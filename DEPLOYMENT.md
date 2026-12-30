# Deploy Onward with GitHub and Cloudflare Workers

Onward is configured for Cloudflare Workers using the OpenNext adapter. It keeps Next.js server routes, Google sign-in, Supabase sync and the installable offline app. The existing Supabase project remains the database; this setup requires no Cloudflare R2, D1 or Queues resources.

Nothing is pushed or deployed by preparing these files. You will push to GitHub and connect that repository in Cloudflare.

## 1. Push the project

Create an empty GitHub repository (private is fine), then run these commands in the project folder. Replace the remote URL with your repository's URL:

```sh
git add .
git commit -m "Prepare Onward for Cloudflare Workers"
git remote add origin https://github.com/YOUR_USERNAME/onward.git
git push -u origin main
```

If your remote already exists, omit `git remote add origin`. Check it with `git remote -v`.

The environment files, `.open-next`, `.wrangler`, `.next`, dependencies and generated screenshots are ignored. Commit `package-lock.json`, `wrangler.jsonc`, `open-next.config.ts`, `.node-version` and the database migration files.

## 2. Choose your Workers address

In Cloudflare, open **Workers & Pages** and set up your account's `workers.dev` subdomain if prompted. The Worker is named **onward** in `wrangler.jsonc`, so its production URL will be:

```text
https://onward.YOUR_SUBDOMAIN.workers.dev
```

Use the actual account subdomain shown in your dashboard. No domain purchase is needed. If you change the Worker name, change both `name` and `services[0].service` in `wrangler.jsonc` to the same name before pushing.

## 3. Connect GitHub in Cloudflare

1. In **Workers & Pages → Create application**, connect GitHub and select the Onward repository. Create a **Worker**, not a static Pages project.
2. Use these settings:

| Setting           | Value                              |
| ----------------- | ---------------------------------- |
| Worker name       | `onward`                           |
| Production branch | `main`                             |
| Root directory    | Repository root (`./`)             |
| Build command     | `npm run cf:build`                 |
| Deploy command    | `npm run cf:deploy`                |
| Node.js           | `24` (also set by `.node-version`) |

Cloudflare installs dependencies from the lockfile. Do not configure an `out` directory or a Pages build-output directory. OpenNext generates `.open-next/worker.js` and `.open-next/assets`; Wrangler already points to them. The deploy command uses that build, so the project is not rebuilt a second time.

For the first deployment, disable non-production branch/preview builds. Authentication is configured for one stable production origin. A preview URL needs its own matching build-time site URL and Supabase callback allowlist entry to complete Google sign-in.

## 4. Set build and runtime variables

Before building, open the Worker's **Settings → Builds → Build variables and secrets**. Add:

| Name                                   | Value                                               |
| -------------------------------------- | --------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | The same project URL as your local `.env.local`     |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The same publishable key as your local `.env.local` |
| `NEXT_PUBLIC_SITE_URL`                 | `https://onward.YOUR_SUBDOMAIN.workers.dev`         |
| `NODE_VERSION`                         | `24`                                                |

Also add the three `NEXT_PUBLIC_` values in **Settings → Variables and Secrets** for the Worker runtime. These are public app settings. Wrangler's `keep_vars` configuration preserves runtime variables set in the dashboard across deployments. Do not put a service-role key, database password or Google client secret into the app.

Build variables and runtime variables are separate settings. Setting only runtime values does not rebuild the client bundle. After changing any `NEXT_PUBLIC_` value, trigger a new build and deployment. The pre-build check rejects missing configuration and a localhost site URL in CI.

Keep `.env.local` pointed at `http://localhost:3001` for local work. Do not commit it. Local values are not sent to Cloudflare through Git; enter production values in the dashboard.

If the dashboard starts a build before you can enter variables, let that attempt fail, add the settings, then retry. The environment check deliberately fails instead of deploying an unconfigured account app.

## 5. Update Supabase for Google login

Use your existing Supabase project so existing synced plans remain available. In **Authentication → URL Configuration**:

- **Site URL:** `https://onward.YOUR_SUBDOMAIN.workers.dev`
- **Redirect URLs:** add `https://onward.YOUR_SUBDOMAIN.workers.dev/auth/callback`
- Keep `http://localhost:3001/auth/callback` for local development.

Your Google Cloud authorized redirect URI stays as the Supabase callback:

```text
https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback
```

The Google client ID and secret already saved in Supabase can remain. If the Google OAuth app is still in Testing, only its configured test users can sign in.

The current connected database has both migrations already applied. If you choose a fresh Supabase project, run both SQL migrations in filename order, as explained in [SUPABASE_SETUP.md](SUPABASE_SETUP.md).

## 6. Deploy and verify

Select **Save and Deploy**, or retry the build after saving the variables. Once the deployment succeeds:

1. Open the stable `onward.YOUR_SUBDOMAIN.workers.dev` URL.
2. Sign in with the same Google account. Confirm you return to that HTTPS URL rather than localhost.
3. Check that your plans and 90-day program load. Add a task, wait for sync, then reload.
4. Sign in on your phone and check that task appears there.
5. Open the app online once, then install it from Chrome's menu or iPhone Safari's **Share → Add to Home Screen**. Test offline access after the initial load.

Every later push to `main` triggers a new Cloudflare build and deployment. Device-only localhost records stay in that browser and origin; sync them to your account or use a backup to move them.

## Local Workers checks

Use Node.js 24. The normal Next.js workflow (`npm run dev`) remains available.

```sh
npm ci
npm run typecheck
npm run test:unit
npm run cf:build
npm run cf:check
```

`cf:check` performs a local deployment dry run and reports bundle size without publishing. To preview in Cloudflare's local Workers runtime with the existing localhost login origin, stop the Next.js server on port 3001 first, then run:

```sh
npm run cf:preview -- --port 3001
```

Optional local Workers browser tests use port 3002:

```sh
npx playwright install chromium
npm run test:worker -- --workers=2
```

Those tests verify account gates, redirect/origin protections, local planning, backups, mobile layouts and offline behavior. They do not sign in to Google or prove that the deployed Cloudflare account's settings are correct.

For a manual CLI deployment, after configuring production build values and logging in with `npx wrangler login`, run `npm run cf:build` and `npm run cf:deploy`. The normal GitHub workflow above does not require running those commands on your laptop.

## Hosting limits

Start with Workers Free. This configuration does not provision paid storage or enable a paid plan. Free Workers still have request and CPU quotas; a successful local build is not a guarantee that every production request fits those quotas. Check Cloudflare's Metrics and build logs after the first deployment, especially sign-in and server-rendered pages. Supabase has its own quotas.

OpenNext currently labels Next.js `proxy.ts` support experimental. The Workers tests exercise Onward's origin protections and login gate, but a real Google callback and cross-device sync must also be verified on the production URL.

Official references: [OpenNext setup](https://opennext.js.org/cloudflare/get-started), [environment variables](https://opennext.js.org/cloudflare/howtos/env-vars), [Cloudflare Git integration](https://developers.cloudflare.com/workers/ci-cd/builds/), [Workers build settings](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/).
