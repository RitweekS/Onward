import { test, expect } from "@playwright/test";
import { localDate, shiftDate } from "../lib/model";
async function nav(page: import("@playwright/test").Page, name: string) {
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name, exact: true })
    .click();
}
test("career plan edits, resolution links, learning reviews and linked weekly/daily work persist", async ({
  page,
}) => {
  await page.goto("/local");
  await page.getByRole("button", { name: "Skip tour" }).click();
  await nav(page, "Resolutions");
  await page.getByRole("button", { name: "New resolution" }).click();
  await page
    .getByRole("textbox", { name: "What direction matters to you?" })
    .fill("Grow my career");
  await page.getByRole("button", { name: "Save resolution" }).click();
  await nav(page, "90-day plan");
  await expect(
    page.getByRole("heading", {
      name: "90-Day Career Transformation Plan",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByText("20h / week")).toBeVisible();
  await expect(
    page.getByRole("tab", { name: /Days 31–60 Advanced Engineering/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit plan", exact: true }).click();
  await page.getByLabel("Plan title", { exact: true }).fill("My SDE-2 plan");
  await page
    .getByLabel("Linked resolution")
    .selectOption({ label: "Grow my career" });
  await page.getByLabel("Backend hours", { exact: true }).fill("7");
  await page.getByRole("button", { name: "Save plan", exact: true }).click();
  await expect(page.getByText("21h / week")).toBeVisible();
  await page
    .getByRole("checkbox", { name: "HTTP: Learn", exact: true })
    .check();
  await page
    .getByLabel("HTTP learned on", { exact: true })
    .fill(shiftDate(localDate(), -7));
  await expect(page.getByText("3 due", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Review HTTP day 1", exact: true })
    .click();
  await expect(page.getByText("2 due", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Weekly goal", exact: true }).click();
  await page
    .getByRole("textbox", { name: "What would you like to achieve?" })
    .fill("Finish backend fundamentals");
  await expect(
    page.getByRole("combobox", { name: "Supports", exact: true }),
  ).toHaveValue("career-plan-90-v1");
  await page.getByRole("button", { name: "Save goal", exact: true }).click();
  await expect(
    page.getByText("1 linked weekly goals", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Daily task", exact: true }).click();
  await page
    .getByRole("textbox", { name: "What would you like to do?" })
    .fill("Build a REST endpoint");
  await expect(
    page.getByRole("combobox", { name: "Supports", exact: true }),
  ).toHaveValue("career-plan-90-v1");
  await page.getByRole("button", { name: "Save task", exact: true }).click();
  await page.getByText("Linked daily tasks", { exact: true }).click();
  await expect(
    page.getByText("Build a REST endpoint", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Storage status")).toHaveAttribute(
    "data-save-state",
    "saved",
  );
  await page.reload();
  await nav(page, "90-day plan");
  await expect(
    page.getByRole("heading", { name: "My SDE-2 plan", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "HTTP: Learn", exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "HTTP: day 1 revision", exact: true }),
  ).toBeChecked();
  await expect(page.getByRole("combobox", { name: "Your plans" })).toHaveCount(
    0,
  );
  await page.screenshot({
    path: "tests/career-plan-desktop.png",
    fullPage: true,
  });
});
test("90-day plan fits narrow phones and all phases are accessible", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto("/local");
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("button", { name: "90-day plan", exact: true })
    .click();
  await page
    .getByRole("tab", { name: /Days 61–90 Interview Readiness/ })
    .click();
  await expect(
    page.getByText("Salary negotiation", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Edit plan", exact: true }).click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(page.getByLabel("Phase 3 topics")).toContainText(
    "Salary negotiation",
  );
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.screenshot({
    path: "tests/career-plan-mobile.png",
    fullPage: true,
  });
});
