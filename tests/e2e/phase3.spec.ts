import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function login(page: import("@playwright/test").Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("ChangeMe!123");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

test.describe("Phase 3 timers", () => {
  test.setTimeout(60_000);

  test("Rohan starts, pauses, stops timer; dock + timesheet entry", async ({ page }) => {
    await login(page, "rohan@aarambhgrow.local");
    await page.goto("/my-day");
    await expect(page.getByRole("heading", { name: "My Day" })).toBeVisible();

    // Prefer a Start timer button on My Day
    const start = page.getByRole("button", { name: "Start timer" }).first();
    await expect(start).toBeVisible({ timeout: 15_000 });
    await start.click();

    const dock = page.getByLabel("Timer dock");
    await expect(dock).toBeVisible({ timeout: 15_000 });
    await dock.getByRole("button", { name: "Pause", exact: true }).click();
    await expect(dock.getByText(/paused/i)).toBeVisible();
    await dock.getByRole("button", { name: "Resume", exact: true }).click();

    await dock.getByRole("button", { name: "Stop", exact: true }).click();
    await dock.getByPlaceholder("What did you work on?").fill("E2E timer work");
    await dock.getByRole("button", { name: "Confirm" }).click();

    await page.goto("/timesheets");
    await expect(page.getByRole("heading", { name: "Timesheets" })).toBeVisible();
    await expect(page.getByText(/Submission summary/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Total hours/i).first()).toBeVisible();
  });

  test("my-day with dock axe serious+critical", async ({ page }) => {
    await login(page, "rohan@aarambhgrow.local");
    await page.goto("/my-day");
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    const serious = results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(serious).toEqual([]);
  });
});
