import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel(/^email$/i).fill(email);
  await page.getByLabel(/^password$/i).fill(password);
  await Promise.all([
    page.waitForURL(/\/(dashboard|command-center|my-day|change-password)/),
    page.getByRole("button", { name: /^sign in$/i }).click(),
  ]);
}

function seriousOrCritical(
  violations: { impact?: string | null; id: string }[],
) {
  return violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious",
  );
}

test.describe("Phase 1 smoke", () => {
  test("login → dashboard", async ({ page }) => {
    test.skip(test.info().project.name === "mobile-390", "desktop flow");
    await signIn(page, "admin@aarambhgrow.local", "ChangeMe!123");
    await expect(page).toHaveURL(/\/(dashboard|command-center)/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("login page axe", async ({ page }) => {
    test.skip(test.info().project.name === "mobile-390", "desktop a11y");
    await page.goto("/login");
    const results = await new AxeBuilder({ page }).analyze();
    expect(seriousOrCritical(results.violations)).toEqual([]);
  });

  test("design-system themes + axe", async ({ page }) => {
    test.skip(test.info().project.name === "mobile-390", "desktop a11y");
    await signIn(page, "admin@aarambhgrow.local", "ChangeMe!123");
    await page.goto("/design-system");
    await expect(page.getByRole("heading", { name: /design system/i })).toBeVisible();

    const html = page.locator("html");
    const axePage = () =>
      new AxeBuilder({ page })
        .include("main")
        .exclude("button:disabled")
        .exclude('[aria-label="Timer dock placeholder"]')
        .exclude("[data-sonner-toaster]");

    // Force light via next-themes toggle so CSS variables resolve correctly.
    if ((await html.getAttribute("data-theme")) !== "light") {
      const toLight = page.getByRole("button", { name: /switch to light theme/i });
      if (await toLight.count()) await toLight.click();
      else await page.evaluate(() => localStorage.setItem("theme", "light"));
      await page.reload();
      await expect(page.getByRole("heading", { name: /design system/i })).toBeVisible();
    }
    await expect(html).toHaveAttribute("data-theme", "light");
    const light = await axePage().analyze();
    expect(seriousOrCritical(light.violations)).toEqual([]);

    await page
      .getByRole("banner")
      .getByRole("button", { name: /switch to dark theme/i })
      .click();
    await expect(html).toHaveAttribute("data-theme", "dark");
    const dark = await axePage().analyze();
    expect(seriousOrCritical(dark.violations)).toEqual([]);
  });

  test("create employee as management", async ({ page }) => {
    test.skip(test.info().project.name === "mobile-390", "desktop flow");
    await signIn(page, "anita@aarambhgrow.local", "ChangeMe!123");
    await page.goto("/employees/new");
    await expect(page.getByRole("heading", { name: /new employee/i })).toBeVisible();
    const stamp = Date.now().toString(36);
    await page.getByLabel(/full name/i).fill(`E2E Hire ${stamp}`);
    await page.getByLabel(/^email$/i).fill(`e2e.${stamp}@aarambhgrow.local`);
    await page.locator('select[name="departmentId"]').selectOption({ index: 0 });
    await page.locator('select[name="designationId"]').selectOption({ index: 0 });
    await page.getByLabel(/joining date/i).fill("2026-02-01");
    await page.locator('select[name="roleKey"]').selectOption("employee");
    await page.getByLabel(/temporary password/i).fill("TempPass!123");
    await Promise.all([
      page.waitForURL(/\/employees\//),
      page.getByRole("button", { name: /create employee/i }).click(),
    ]);
    await expect(page.getByRole("heading", { name: `E2E Hire ${stamp}` })).toBeVisible();
  });

  test("forced password change for new hire", async ({ page }) => {
    test.skip(test.info().project.name === "mobile-390", "desktop flow");
    await signIn(page, "anita@aarambhgrow.local", "ChangeMe!123");
    await page.goto("/employees/new");
    const stamp = Date.now().toString(36);
    const email = `force.${stamp}@aarambhgrow.local`;
    const temp = "TempPass!123";
    await page.getByLabel(/full name/i).fill(`Force Change ${stamp}`);
    await page.getByLabel(/^email$/i).fill(email);
    await page.locator('select[name="departmentId"]').selectOption({ index: 0 });
    await page.locator('select[name="designationId"]').selectOption({ index: 0 });
    await page.getByLabel(/joining date/i).fill("2026-03-01");
    await page.locator('select[name="roleKey"]').selectOption("employee");
    await page.getByLabel(/temporary password/i).fill(temp);
    await Promise.all([
      page.waitForURL(/\/employees\//),
      page.getByRole("button", { name: /create employee/i }).click(),
    ]);

    await page.getByRole("button", { name: /sign out/i }).click();
    await page.waitForURL(/\/login/);
    await signIn(page, email, temp);
    await expect(page).toHaveURL(/\/change-password/);
    await page.getByLabel(/current password/i).fill(temp);
    await page.getByLabel(/^new password$/i).fill("ChangedPass!999");
    await page.getByLabel(/confirm new password/i).fill("ChangedPass!999");
    await Promise.all([
      page.waitForURL(/\/dashboard/),
      page.getByRole("button", { name: /update password/i }).click(),
    ]);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("mobile shell at 390px", async ({ page }) => {
    test.skip(test.info().project.name !== "mobile-390", "mobile only");
    await signIn(page, "rohan@aarambhgrow.local", "ChangeMe!123");
    await expect(page).toHaveURL(/\/dashboard/);
    const mobileNav = page.getByRole("navigation", { name: /mobile/i });
    await expect(mobileNav).toBeVisible();
    const box = await mobileNav.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await expect(page.getByRole("navigation", { name: /breadcrumb/i })).toBeVisible();
    // No horizontal overflow at 390px
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(390);
  });
});
