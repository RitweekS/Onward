import { test, expect } from "@playwright/test";
import { sampleData } from "../lib/model";
async function enter(page: import("@playwright/test").Page) {
  await page.goto("/local");
  await page.getByRole("button", { name: "Skip tour" }).click();
}
async function nav(page: import("@playwright/test").Page, name: string) {
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name, exact: true })
    .click();
}
test("create linked plans, track time and learning, persist and export", async ({
  page,
}) => {
  await enter(page);
  await nav(page, "Resolutions");
  await page.getByRole("button", { name: "New resolution" }).click();
  await page
    .getByRole("textbox", { name: "What direction matters to you?" })
    .fill("Become a better developer");
  await page.getByRole("button", { name: "Save resolution" }).click();
  await expect(
    page.getByRole("heading", { name: "Become a better developer" }),
  ).toBeVisible();
  await nav(page, "Goals");
  await page.getByRole("button", { name: "New weekly goal" }).click();
  await page
    .getByRole("textbox", { name: "What would you like to achieve?" })
    .fill("Learn TypeScript");
  await page.getByText("Supports a bigger intention").click();
  await page
    .getByRole("combobox", { name: "Supports" })
    .selectOption({ label: "Resolution: Become a better developer" });
  await page.getByRole("button", { name: "Save goal" }).click();
  await page
    .getByRole("button", { name: "Add task", exact: true })
    .first()
    .click();
  await page
    .getByRole("textbox", { name: "What would you like to do?" })
    .fill("Practice union types");
  await page.getByText("Time planning").click();
  await page.getByLabel("Planned start").fill("10:00");
  await page.getByLabel("Planned end").fill("11:00");
  await page.getByLabel("Actual start").fill("10:15");
  await page.getByLabel("Actual end").fill("11:00");
  await page.locator("summary").filter({ hasText: "Learning note" }).click();
  await page
    .getByRole("textbox", { name: "Learning note" })
    .fill("Union types allow multiple possible types.");
  await page.getByLabel("Revise later").check();
  await page.getByRole("button", { name: "Save task" }).click();
  await nav(page, "Today");
  await page
    .getByRole("button", { name: "Complete Practice union types", exact: true })
    .click();
  await expect(page.getByLabel("Storage status")).toHaveAttribute(
    "data-save-state",
    "saved",
  );
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Reopen Practice union types" }),
  ).toBeVisible();
  await nav(page, "Review");
  await expect(
    page.getByText("Union types allow multiple possible types.").first(),
  ).toBeVisible();
  await expect(page.getByText("0h 45m").first()).toBeVisible();
  await page
    .getByRole("button", { name: "Share your week", exact: true })
    .click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save image", exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/onward-week.*png/);
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Reviewed", exact: true }).click();
  await expect(page.getByText("Nothing waiting for revision.")).toBeVisible();
});
test("mobile walkthrough, navigation and no horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/local");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Start my own chapter" }).click();
  for (const tab of ["Today", "Calendar", "Goals", "Resolutions", "Review"]) {
    await page
      .getByRole("navigation", { name: "Mobile navigation" })
      .getByRole("button", { name: tab, exact: true })
      .click();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.screenshot({ path: "tests/mobile.png", fullPage: true });
});
test("invalid times are rejected and backup round trip works", async ({
  page,
}) => {
  await enter(page);
  await page
    .getByRole("button", { name: "Add task", exact: true })
    .first()
    .click();
  await page
    .getByRole("textbox", { name: "What would you like to do?" })
    .fill("A task");
  await page.getByText("Time planning").click();
  await page.getByLabel("Planned start").fill("14:00");
  await page.getByLabel("Planned end").fill("13:00");
  await page.getByRole("button", { name: "Save task" }).click();
  await expect(page.locator(".warning[role=alert]")).toContainText(
    "End time must be after start",
  );
  await page.getByLabel("Planned end").fill("15:00");
  await page.getByRole("button", { name: "Save task" }).click();
  await page.getByRole("button", { name: "Settings & backup" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export backup" }).click();
  const saved = await download;
  const path = await saved.path();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Edit A task", exact: true }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("A task", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Settings & backup" }).click();
  page.once("dialog", (d) => d.accept());
  await page.locator("input[type=file]").setInputFiles(path!);
  await expect(page.getByRole("status")).toContainText("Backup restored");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByText("A task", { exact: true })).toBeVisible();
});

test("existing examples are removed while personal tasks survive refresh", async ({
  page,
}) => {
  await enter(page);
  const data = sampleData();
  data.tasks.push({
    ...data.tasks[0],
    id: "personal-task",
    title: "Keep my own task",
  });
  data.demo = false;
  data.settings.onboarded = true;
  await page.evaluate(async (data) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("onward");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction("state", "readwrite");
      transaction.objectStore("state").put({ id: "main", data });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    database.close();
  }, data);
  await page.reload();
  await expect(
    page.getByRole("button", {
      name: "Complete Keep my own task",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Design the first screen of my project", { exact: true }),
  ).toHaveCount(0);
  await nav(page, "Resolutions");
  await expect(
    page.getByRole("heading", { name: "Build things that matter" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Settings & backup" }).click();
  await expect(
    page.getByRole("button", { name: "Add sample data" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", {
      name: "Complete Keep my own task",
      exact: true,
    }),
  ).toBeVisible();
});

test("old demo links no longer populate a workspace", async ({ page }) => {
  await page.goto("/local?demo=1");
  await page.getByRole("button", { name: "Skip tour" }).click();
  await expect(page.locator(".task-row")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Add sample data" }),
  ).toHaveCount(0);
});
