import { test, expect } from "@playwright/test";

async function login(page: import("@playwright/test").Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("ChangeMe!123");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

test.describe("Phase 6 KPI appraisal", () => {
  test.setTimeout(120_000);

  test("calculate → adjust → approve → publish → acknowledge", async ({ page }) => {
    const period = "2026-08";

    await login(page, "anita@aarambhgrow.local");
    await page.goto(`/appraisals?period=${period}`);
    await expect(page.getByRole("heading", { name: /appraisals/i })).toBeVisible();

    // Rating form is the second employee select on the page
    const ratingForm = page.locator("form").filter({ has: page.getByRole("button", { name: /save manager rating/i }) });
    await ratingForm.locator('select[name="employeeId"]').selectOption({ label: "Rohan Deshmukh" });
    await ratingForm.locator('input[name="rating"]').fill("4");
    await ratingForm.getByRole("button", { name: /save manager rating/i }).click();

    await page.goto(`/appraisals?period=${period}`);
    const calcForm = page.locator("form").filter({ has: page.getByRole("button", { name: /calculate evaluation/i }) });
    await calcForm.locator('select[name="employeeId"]').selectOption({ label: "Rohan Deshmukh" });
    await calcForm.getByRole("button", { name: /calculate evaluation/i }).click();
    await expect(page).toHaveURL(new RegExp(`period=${period}`));

    const link = page.getByRole("link", { name: "Rohan Deshmukh" }).first();
    await expect(link).toBeVisible({ timeout: 15_000 });
    await link.click();
    await expect(page.getByTestId("score-anatomy-ring")).toBeVisible();
    await expect(page.getByTestId("score-anatomy-rows")).toBeVisible();

    await page.getByRole("button", { name: /open review/i }).click();
    await page.locator('input[name="revisedScore"]').fill("72.00");
    await page.locator('input[name="reason"]').fill("e2e adjustment");
    await page.getByRole("button", { name: /^adjust$/i }).click();
    await expect(page.getByTestId("adjustment-timeline")).toContainText(/e2e adjustment/i);

    await page.locator('input[name="justification"]').fill("Coverage accepted for e2e");
    await page.getByRole("button", { name: /^approve$/i }).click();
    await page.getByRole("button", { name: /^publish$/i }).click();
    await expect(page.getByText(/published/i).first()).toBeVisible({ timeout: 15_000 });

    await login(page, "rohan@aarambhgrow.local");
    await page.goto("/my-appraisal");
    await expect(page.getByRole("heading", { name: /my appraisal/i })).toBeVisible();
    const ack = page.getByRole("button", { name: /acknowledge/i });
    if (await ack.isVisible().catch(() => false)) {
      await ack.click();
      await expect(page.getByText(/acknowledged/i).first()).toBeVisible({ timeout: 15_000 });
    }
  });
});
