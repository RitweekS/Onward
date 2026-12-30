# Deploy Onward with GitHub and Vercel

The repository is initialized locally on `main`. You will create the GitHub repository and push it. No remote repository or live deployment has been created by this setup.

## 1. Push to GitHub

Create an empty GitHub repository named `onward` (private is fine). Leave the README, license and .gitignore options unchecked because the project already has files.

In this project's terminal, replace `YOUR_USERNAME` with your GitHub username:

```sh
git add .
git commit -m "Initial Onward app"
git remote add origin https://github.com/YOUR_USERNAME/onward.git
git push -u origin main
```

`.env.local`, dependencies, build output, browser test artifacts and `.vercel` are ignored. Commit `.env.example`, `package-lock.json` and the Supabase migration. The database and users are not stored in GitHub.

## 2. Import the repository into Vercel

1. Open [Vercel New Project](https://vercel.com/new) and import your GitHub repository.
2. Use the **Next.js** framework and the repository root (`./`).
3. Choose your project name. Its assigned production domain will usually resemble `onward-yourname.vercel.app`; use the domain Vercel actually assigns.
4. The repository sets Node.js **24.x**, install command **npm ci**, and build command **npm run build**. Leave the output directory at the Next.js default; do not set it to `out`.
5. Add the environment variables below before deploying. If you do not yet know the production domain, deploy once to obtain it, update `NEXT_PUBLIC_SITE_URL`, and redeploy before testing Google sign-in.

| Environment variable                   | Production value                                                        |
| -------------------------------------- | ----------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Your existing Supabase project URL from `.env.local`                    |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Your existing publishable key from `.env.local`                         |
| `NEXT_PUBLIC_SITE_URL`                 | Your exact production origin, e.g. `https://onward-yourname.vercel.app` |

Set these for **Production**. Use the existing Supabase project to retain your synced plans. Keep your local `.env.local` site URL as `http://localhost:3001`.

Google's client secret stays in Supabase. Vercel does not need a database password, service-role key or Google client secret. `NEXT_PUBLIC_` values are bundled at build time, so changing them requires a new deployment.

The custom build command also generates `public/sw.js` for offline support. Vercel supplies HTTPS and runs the Next.js server routes used by authentication and sync.

## 3. Allow the production login URL in Supabase

In **Supabase → Authentication → URL Configuration**:

- Set **Site URL** to your exact production origin: `https://onward-yourname.vercel.app`.
- Add `https://onward-yourname.vercel.app/auth/callback` to **Redirect URLs**.
- Keep `http://localhost:3001/auth/callback` for local development.

The Google Cloud **Authorized redirect URI** remains the Supabase callback:

```text
https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback
```

The Google client ID and secret already saved in Supabase can remain in place. If Google's OAuth app is still in Testing, only its configured test users can sign in; add testers there before inviting them.

For now, test login on the stable production domain. Each preview origin needs a matching `NEXT_PUBLIC_SITE_URL` and explicit Supabase callback allowlist entry. Do not reuse the production site URL for authenticated preview testing, because cookies and the PKCE verifier belong to the origin that started the login.

## 4. Verify the deployment

1. Open the production URL and sign in with the same Google account.
2. Confirm the existing synced plans appear.
3. Add a task, wait for the account sync status, and reload.
4. Sign in on your phone and confirm that task appears there.
5. Install the app from Chrome's menu or iPhone Safari's **Share → Add to Home Screen**. Open it online once before trying offline mode.

Device-only data at localhost remains in that browser and origin. Only records already synced to your account appear automatically at the production URL. Export and restore a backup if you need to move unsynced device-only records.

Future pushes to the connected production branch (`main`) trigger Vercel deployments automatically. If the site changes domains, update both Vercel's `NEXT_PUBLIC_SITE_URL` and Supabase's URL configuration, then redeploy.

References: [Vercel Next.js](https://vercel.com/docs/frameworks/full-stack/nextjs), [Vercel configuration](https://vercel.com/docs/project-configuration), [Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions), [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).
