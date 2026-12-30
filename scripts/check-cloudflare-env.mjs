import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { loadEnvConfig } = require("@next/env");
loadEnvConfig(process.cwd());
const required = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_SITE_URL",
];
for (const key of required) {
  if (!process.env[key]?.trim())
    throw new Error(`Set ${key} before building Onward for Cloudflare.`);
}
const site = new URL(process.env.NEXT_PUBLIC_SITE_URL);
const local = ["localhost", "127.0.0.1", "[::1]"].includes(site.hostname);
if (
  site.username ||
  site.password ||
  site.pathname !== "/" ||
  site.search ||
  site.hash ||
  (!local && site.protocol !== "https:") ||
  !["http:", "https:"].includes(site.protocol)
)
  throw new Error(
    "NEXT_PUBLIC_SITE_URL must be an HTTPS origin without a path, e.g. https://onward.your-subdomain.workers.dev. Localhost is allowed for local previews.",
  );
if (process.env.CI && local)
  throw new Error(
    "Set NEXT_PUBLIC_SITE_URL to your production HTTPS origin in Cloudflare Build variables before deploying.",
  );
const supabase = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
if (supabase.protocol !== "https:")
  throw new Error("Use the HTTPS URL of your hosted Supabase project.");
if (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.startsWith("sb_secret_"))
  throw new Error("Use a Supabase publishable key, never a secret key.");
console.log(
  "Cloudflare build environment is configured. Connection values were not printed.",
);
