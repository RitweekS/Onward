import { test, expect } from "@playwright/test";
test("configured cloud workspace requires login while the local planner stays available", async ({
  page,
  request,
}) => {
  test.skip(
    process.env.ONWARD_CONFIGURED_TEST !== "1",
    "Run against a build configured with Supabase.",
  );
  const response = await request.get("/", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(new URL(response.headers().location, response.url()).pathname).toBe(
    "/login",
  );
  await page.goto("/local");
  await page.getByRole("button", { name: "Skip tour" }).click();
  await expect(
    page.getByRole("heading", { name: "A fresh day, a fresh start." }),
  ).toBeVisible();
  await expect(page.getByLabel("Storage status")).toHaveAttribute(
    "data-save-state",
    "saved",
  );
});
