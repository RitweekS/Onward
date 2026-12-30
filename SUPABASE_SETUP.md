# Connect Onward to Supabase

Onward now supports Google sign-in, private account storage, account-scoped offline caches, and queued cross-device sync. If the Supabase environment variables are empty, the existing device-only workspace remains available.

## 1. Project connection

Create `.env.local` from `.env.example` and fill in:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
NEXT_PUBLIC_SITE_URL=http://localhost:3001
```

Find the URL and publishable key in your project's **Connect** dialog or **Settings → API**. These two values are intended to be public. Do not use a `service_role` or `sb_secret_` key. No database password or elevated key is needed by Onward.

Restart development or rebuild production after changing these variables. `NEXT_PUBLIC_` variables are bundled at build time.

## 2. Database migration

Open **Supabase → SQL Editor**, paste the complete contents of:

[`supabase/migrations/20261226083219_onward_account_sync.sql`](supabase/migrations/20261226083219_onward_account_sync.sql)

Then run [`supabase/migrations/20261230035917_ninety_day_plans.sql`](supabase/migrations/20261230035917_ninety_day_plans.sql) to accept 90-day plans and the one-time career-template marker. Apply both files in order for a new project; existing projects only need the new migration. Alternatively use the Supabase CLI with `supabase db push` against the correct linked project.

The migration creates:

- `onward_records`, with separate records for tasks, goals/resolutions, habit definitions, daily habit entries, weekly reflections, and account settings.
- Owner-based Row Level Security for reads.
- An invoker-only public RPC, `onward_apply_changes`, backed by a restricted definer function in the unexposed `onward_private` schema. It derives ownership from `auth.uid()`, validates data, checks record versions, and commits each batch atomically.
- Deletion tombstones so a device reconnecting later does not bring back deleted work.

Authenticated users cannot insert, update, or delete table rows directly; they use the validated RPC. Anonymous callers cannot read the table or call the RPC. No service-role key is used by the application.

## 3. Google sign-in

In **Google Cloud / Google Auth Platform**:

1. Create or select a project.
2. Configure the consent screen/audience. Use the basic `openid`, email, and profile scopes.
3. While the app is in testing, add your own Google account as a test user. Add any other testers explicitly.
4. Create an OAuth client of type **Web application**.
5. Add this **Authorized redirect URI**:

   ```text
   https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback
   ```

   This is the Supabase callback, not Onward's callback.

In **Supabase → Authentication → Sign In / Providers → Google**:

1. Enable Google.
2. Paste your Google client ID and client secret there.
3. Save.

Keep the Google secret in the Supabase dashboard. Do not commit it or send it in chat. Basic Google sign-in does not require an OTP email provider.

## 4. Supabase redirect settings

In **Authentication → URL Configuration**:

- **Site URL:** `http://localhost:3001` for development.
- **Redirect URLs:** add `http://localhost:3001/auth/callback`.

For deployment, add your production `https://YOUR_SITE/auth/callback`, set the Site URL to your production origin, and set `NEXT_PUBLIC_SITE_URL` to the same origin. Use exact callback URLs rather than broad production wildcards.

## 5. Run

```sh
npm run dev
```

Open `http://localhost:3001`. When Supabase is configured, the app sends signed-out visitors to `/login`. After Google is enabled, choose **Continue with Google**. Supabase creates the user and Onward opens their private workspace. **Continue on this device** opens `/local`, which retains the original device-only planner while account setup is unfinished.

Production now requires the Next.js runtime:

```sh
npm run build
npm start
```

The app no longer deploys as an `out` directory. Use a host that supports Next.js server routes. The previous `scripts/serve.mjs` static server is legacy and is no longer used by `npm start`.

## Existing local plans

After sign-in, Onward detects real plans in the existing device-only database and offers **Review import**. It shows counts before importing. The original local copy remains intact. Imported record IDs are namespaced per device, so repeating the import does not duplicate or overwrite account records.

New accounts start empty. Built-in sample records from older versions are removed without removing personal records.

## Sync and offline behavior

- Supabase is the shared saved copy. IndexedDB is an account-specific local cache and durable queue.
- Each record has a version. Edits to different records merge. Competing edits to the same record require choosing the device or cloud version.
- Changes upload while the app is open. Sync also runs when the window regains focus, reconnects, and approximately every 30 seconds while online. There is no guarantee of background upload after closing the app.
- A fresh device needs an internet connection and sign-in before it can open an account offline.
- The service worker caches public assets and an account-neutral `/offline` shell. It never caches authenticated page HTML, API responses, or authentication routes.
- Theme and backup-export time stay device-specific. Tasks, goals, habits, learning notes, reflections, display name, and reminder preference sync.
- Signing out clears that account's cache and offline marker on this device. Pending changes must sync (or be resolved) before signing out. Exporting a backup does not automatically discard pending changes.
- This is browser storage, not an encrypted vault. Anyone with access to an unlocked browser profile may access its cached records.

## Verification

```sh
npm run typecheck
npm run test:unit
npm run build
ONWARD_PRODUCTION_TEST=1 npm test
```

Unit tests execute the migration in an embedded PostgreSQL instance and exercise ownership isolation, atomic conflicts, idempotent retries, rejected direct writes, offline recovery, local imports, and sync merging. Browser tests cover the local fallback and offline PWA. Google authentication and real Supabase connectivity must also be checked against your configured project before public release.

Official references:

- [Supabase Next.js server-side auth](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs)
- [Google provider setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
- [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
