import { test, expect } from "@playwright/test";
test("production app opens offline, retains local records and exports reminders", async ({
  page,
  context,
}) => {
  test.skip(
    process.env.ONWARD_PRODUCTION_TEST !== "1",
    "Requires the production service worker.",
  );
  await page.goto("/local");
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page
    .getByRole("button", { name: "Add task", exact: true })
    .first()
    .click();
  await page
    .getByRole("textbox", { name: "What would you like to do?" })
    .fill("My offline task");
  await page.getByRole("button", { name: "Save task" }).click();
  await expect(page.getByLabel("Storage status")).toHaveAttribute(
    "data-save-state",
    "saved",
  );
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => resolve(),
          { once: true },
        ),
      );
  });
  const cachedPaths = await page.evaluate(async () => {
    const paths: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys())
        paths.push(new URL(request.url).pathname);
    }
    return paths;
  });
  expect(cachedPaths).not.toContain("/");
  expect(cachedPaths).not.toContain("/login");
  expect(cachedPaths).not.toContain("/api/workspace");
  await context.setOffline(true);
  await expect(page.getByLabel("Storage status")).toHaveAttribute(
    "data-save-state",
    "saved",
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "A fresh day, a fresh start." }),
  ).toBeVisible();
  await page
    .getByRole("button", {
      name: "Complete My offline task",
      exact: true,
    })
    .click();
  await expect(page.getByLabel("Storage status")).toHaveAttribute(
    "data-save-state",
    "saved",
  );
  await page.reload();
  await expect(
    page.getByRole("button", {
      name: "Reopen My offline task",
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Add task", exact: true })
    .first()
    .click();
  await page
    .getByRole("textbox", { name: "What would you like to do?" })
    .fill("My reminder");
  await page.getByText("Time planning").click();
  await page.getByLabel("Planned start").fill("23:00");
  await page.getByLabel("Planned end").fill("23:30");
  await page.getByRole("button", { name: "Save task" }).click();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "Calendar", exact: true })
    .click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export reminders" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.ics$/);
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "Review", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Share your week", exact: true })
    .click();
  const png = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save image", exact: true }).click();
  expect((await png).suggestedFilename()).toMatch(/\.png$/);
});
