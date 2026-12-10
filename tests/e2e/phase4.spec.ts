import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function login(page: import("@playwright/test").Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("ChangeMe!123");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

test.describe("Phase 4 timesheets", () => {
  test.setTimeout(60_000);

  test("employee opens timesheets; axe serious+critical", async ({ page }) => {
    await login(page, "rohan@aarambhgrow.local");
    await page.goto("/timesheets");
    await expect(page.getByRole("heading", { name: "Timesheets" })).toBeVisible();
    await expect(page.getByText("My week")).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    const serious = results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(serious).toEqual([]);
  });
});
