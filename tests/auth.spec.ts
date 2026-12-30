import { test, expect } from "@playwright/test";
test("sign-in screen is responsive and reports provider availability", async ({
  page,
}) => {
  await page.goto("/login");
  await expect(
    page.getByRole("heading", { name: "Make yourself at home." }),
  ).toBeVisible();
  const signIn = page.getByRole("button", { name: "Continue with Google" });
  await expect(signIn).toBeVisible();
  if (await signIn.isDisabled())
    await expect(page.locator(".auth-message").first()).toBeVisible();
  await page.setViewportSize({ width: 320, height: 780 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "tests/account-login.png", fullPage: true });
});
test("private endpoints reject unauthenticated and cross-origin requests", async ({
  request,
}) => {
  const workspace = await request.get("/api/workspace");
  expect(workspace.status()).toBe(401);
  expect(workspace.headers()["cache-control"]).toContain("no-store");
  const forbidden = await request.post("/api/workspace", {
    headers: { Origin: "https://another-site.invalid" },
    data: { changes: [] },
  });
  expect(forbidden.status()).toBe(403);
  const login = await request.post("/auth/sign-in", {
    headers: { Origin: "https://another-site.invalid" },
  });
  expect(login.status()).toBe(403);
  const logout = await request.post("/auth/sign-out", {
    headers: { Origin: "https://another-site.invalid" },
  });
  expect(logout.status()).toBe(403);
  const callback = await request.get(
    "/auth/callback?next=https://another-site.invalid",
    { maxRedirects: 0 },
  );
  expect(callback.status()).toBe(303);
  expect(new URL(callback.headers().location).pathname).toBe("/login");
});

test("OAuth callback redirects to the configured public site instead of 0.0.0.0", async ({
  request,
}) => {
  const result = await request.get("/auth/callback", { maxRedirects: 0 });
  expect(result.status()).toBe(303);
  const location = new URL(result.headers().location);
  expect(location.hostname).toBe("localhost");
  expect(location.port).toBe("3001");
  expect(location.pathname).toBe("/login");
  expect(location.searchParams.get("error")).toBe("oauth");
});
test("opening the login page through the bind host returns to localhost", async ({
  request,
}) => {
  const response = await request.get("/login", {
    headers: { Host: "0.0.0.0:3002" },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toBe("http://localhost:3001/login");
});
