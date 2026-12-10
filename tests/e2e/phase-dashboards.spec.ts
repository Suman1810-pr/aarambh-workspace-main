import { expect, test } from "@playwright/test";

async function login(page: import("@playwright/test").Page, email: string) {
  await page.goto("/login");
  await page.getByLabel(/^email$/i).fill(email);
  await page.getByLabel(/^password$/i).fill("ChangeMe!123");
  await Promise.all([
    page.waitForURL(/\/(dashboard|command-center|my-day|change-password)/),
    page.getByRole("button", { name: /^sign in$/i }).click(),
  ]);
}

test.describe("dashboards / reports / notifications smoke", () => {
  test("command center filters stick in URL and needs-attention links", async ({
    page,
  }) => {
    await login(page, "anita@aarambhgrow.local");
    await page.goto("/command-center?from=2024-01-01&to=2026-12-31");
    await expect(page.getByRole("heading", { name: /command center/i })).toBeVisible();
    expect(page.url()).toContain("from=2024-01-01");
    await expect(page.getByText(/needs attention/i)).toBeVisible();
    await page.getByRole("link", { name: /reviews/i }).first().click();
    await expect(page).toHaveURL(/reviews/);
  });

  test("reports hub export download", async ({ page }) => {
    await login(page, "anita@aarambhgrow.local");
    await page.goto("/reports/department");
    await expect(page.getByRole("heading", { name: /department/i })).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: /export excel/i }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/department\.xlsx/);
  });

  test("bell notifications mark read + settings hub", async ({ page }) => {
    await login(page, "anita@aarambhgrow.local");
    await page.goto("/notifications");
    await expect(page.getByRole("heading", { name: /notifications/i })).toBeVisible();
    const mark = page.getByRole("button", { name: /mark all read|mark read/i }).first();
    if (await mark.isVisible()) {
      await mark.click();
    }
    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: /^settings$/i })).toBeVisible();
    await page.getByRole("link", { name: /leave types/i }).click();
    await expect(page).toHaveURL(/settings\/leave-types/);
  });
});
