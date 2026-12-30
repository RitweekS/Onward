import { test } from "node:test";
import assert from "node:assert/strict";
import {
  appUrl,
  appOrigin,
  sameOrigin,
  isBindingHost,
} from "../../lib/supabase/request";
test("OAuth redirects use the public origin even when Next.js exposes its bind address", () => {
  const previous = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3001";
  try {
    const request = new Request(
      "http://0.0.0.0:3001/auth/callback?code=example",
      {
        headers: {
          host: "localhost:3001",
          "x-forwarded-host": "attacker.invalid",
          origin: "http://localhost:3001",
        },
      },
    );
    assert.equal(appOrigin(request), "http://localhost:3001");
    assert.equal(appUrl(request, "/").href, "http://localhost:3001/");
    assert.equal(
      appUrl(request, "/login?error=oauth").href,
      "http://localhost:3001/login?error=oauth",
    );
    assert.equal(sameOrigin(request), true);
    assert.equal(isBindingHost(request), false);
    assert.equal(
      isBindingHost(
        new Request("http://0.0.0.0:3001/login", {
          headers: { host: "0.0.0.0:3001" },
        }),
      ),
      true,
    );
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previous;
  }
});
test("foreign and missing origins stay rejected and external redirect paths are disallowed", () => {
  const previous = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = "https://onward.example";
  try {
    for (const origin of [
      "https://attacker.invalid",
      "http://0.0.0.0:3001",
      "null",
    ])
      assert.equal(
        sameOrigin(
          new Request("http://0.0.0.0:3001/auth/sign-in", {
            headers: { origin },
          }),
        ),
        false,
      );
    const request = new Request("http://0.0.0.0:3001/auth/sign-in");
    assert.equal(sameOrigin(request), false);
    assert.throws(() => appUrl(request, "//attacker.invalid"));
    assert.throws(() => appUrl(request, "/\\attacker.invalid"));
    assert.throws(() => appUrl(request, "https://attacker.invalid"));
    assert.equal(
      appUrl(request, "/auth/callback").href,
      "https://onward.example/auth/callback",
    );
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previous;
  }
});
