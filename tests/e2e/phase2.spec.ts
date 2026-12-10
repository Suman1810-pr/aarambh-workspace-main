import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel(/^email$/i).fill(email);
  await page.getByLabel(/^password$/i).fill(password);
  await Promise.all([
    page.waitForURL(/\/(dashboard|change-password)/),
    page.getByRole("button", { name: /^sign in$/i }).click(),
  ]);
}

test.describe("Phase 2 projects and tasks", () => {
  test("management creates project + task, assigns Rohan; Rohan starts work", async ({
    page,
  }) => {
    test.skip(test.info().project.name === "mobile-390", "desktop flow");
    test.setTimeout(60_000);

    await signIn(page, "anita@aarambhgrow.local", "ChangeMe!123");
    await page.goto("/projects");
    const stamp = Date.now().toString(36);
    await page.getByLabel(/^name$/i).fill(`E2E Project ${stamp}`);
    await page.locator('select[name="type"]').selectOption("internal");
    await page.locator('select[name="departmentId"]').selectOption({ label: "Web Development" });
    await page.locator('select[name="ownerId"]').selectOption({ label: "Anita Mehra" });
    await Promise.all([
      page.waitForURL(/\/projects\//),
      page.getByRole("button", { name: /create project/i }).click(),
    ]);
    await expect(page.getByRole("heading", { name: `E2E Project ${stamp}` })).toBeVisible();

    const activate = page.getByRole("button", { name: /move to active/i });
    if (await activate.count()) {
      await Promise.all([page.waitForURL(/\/projects\//), activate.click()]);
    }

    await page.goto("/tasks/new");
    await page.getByLabel(/^title$/i).fill(`E2E Task ${stamp}`);
    await page.locator('select[name="departmentId"]').selectOption({ label: "Web Development" });
    await page.locator('select[name="categoryId"]').selectOption({ index: 0 });
    await Promise.all([
      page.waitForURL(/\/tasks\//),
      page.getByRole("button", { name: /create task/i }).click(),
    ]);
    await expect(page.getByRole("heading", { name: `E2E Task ${stamp}` })).toBeVisible();

    await page.locator('select[name="employeeId"]').selectOption({ label: "Rohan Deshmukh" });
    await page.locator('select[name="complexityLevelId"]').selectOption({ index: 0 });
    await page.locator('input[name="estimateHours"]').fill("5.00");
    await page.locator('input[name="deadline"]').fill("2026-12-28T18:00");
    await Promise.all([
      page.waitForURL(/\/tasks\//),
      page.getByRole("button", { name: /^assign$/i }).click(),
    ]);
    await expect(page.getByText("assigned").first()).toBeVisible();

    // User menu is a dropdown (Phase 1 UI polish); open it then sign out.
    await page.getByRole("button", { name: /anita mehra/i }).first().click();
    await page.getByRole("menuitem", { name: /sign out/i }).click();
    await page.waitForURL(/\/login/);
    await signIn(page, "rohan@aarambhgrow.local", "ChangeMe!123");
    await page.goto("/my-day");
    await page.getByRole("link", { name: `E2E Task ${stamp}` }).click();
    await Promise.all([
      page.waitForURL(/\/tasks\//),
      page.getByRole("button", { name: /start timer/i }).first().click(),
    ]);
    await expect(page.getByText("in_progress").first()).toBeVisible();

    await page.getByPlaceholder("Checklist item").fill("Smoke checklist");
    await page.getByRole("button", { name: /^add$/i }).first().click();
    await expect(page.getByText("Smoke checklist")).toBeVisible();
  });

  test("my-day axe serious+critical", async ({ page }) => {
    test.skip(test.info().project.name === "mobile-390", "desktop a11y");
    await signIn(page, "rohan@aarambhgrow.local", "ChangeMe!123");
    await page.goto("/my-day");
    await expect(page.getByRole("heading", { name: /my day/i })).toBeVisible();
    const results = await new AxeBuilder({ page }).include("main").analyze();
    const bad = results.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    );
    expect(bad).toEqual([]);
  });
});
