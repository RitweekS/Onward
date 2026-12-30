import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
function check(overrides: Record<string, string | undefined>) {
  return spawnSync(process.execPath, ["scripts/check-cloudflare-env.mjs"], {
    encoding: "utf8",
    env: {
      ...process.env,
      CI: "1",
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_value",
      NEXT_PUBLIC_SITE_URL: "https://onward.example.workers.dev",
      ...overrides,
    },
  });
}
test("Cloudflare build accepts a production origin without printing connection settings", () => {
  const result = check({});
  assert.equal(result.status, 0, result.stderr);
  assert.ok(!result.stdout.includes("sb_publishable_test_value"));
  assert.ok(!result.stdout.includes("example.supabase.co"));
});
test("Cloudflare build rejects missing settings, unsafe origins and secret keys", () => {
  for (const overrides of [
    { NEXT_PUBLIC_SITE_URL: "http://localhost:3001" },
    { NEXT_PUBLIC_SITE_URL: "https://onward.example.workers.dev/login" },
    { NEXT_PUBLIC_SITE_URL: "http://onward.example.workers.dev" },
    { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "" },
    { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_test_value" },
  ])
    assert.notEqual(check(overrides).status, 0);
});
