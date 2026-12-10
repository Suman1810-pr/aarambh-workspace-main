import { expect, test, type Page } from "@playwright/test";

test.use({ baseURL: "http://localhost:3000" });

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel(/^email$/i).fill("anita@aarambhgrow.local");
  await page.getByLabel(/^password$/i).fill("ChangeMe!123");
  await Promise.all([
    page.waitForURL(/\/(dashboard|command-center|my-day|change-password)/),
    page.getByRole("button", { name: /^sign in$/i }).click(),
  ]);
}

function trackPost403(page: Page) {
  const errors: string[] = [];
  page.on("response", (r) => {
    if (r.status() === 403 && r.request().method() === "POST") {
      errors.push(`403 ${r.url()}`);
    }
  });
  return errors;
}

test.describe("localhost Origin ↔ server actions", () => {
  test("create project from localhost does not 403", async ({ page }) => {
    test.skip(test.info().project.name === "mobile-390", "desktop");
    const errors = trackPost403(page);
    await signIn(page);
    await page.goto("/projects");
    await expect(page.getByRole("heading", { level: 1, name: /projects/i })).toBeVisible({
      timeout: 15_000,
    });

    const stamp = `OriginFix ${Date.now()}`;
    await page.locator('input[name="name"]').fill(stamp);
    await page.locator('select[name="type"]').selectOption("internal");
    const dept = page.locator('select[name="departmentId"]');
    const firstDept = await dept.locator("option").first().getAttribute("value");
    if (firstDept) await dept.selectOption(firstDept);
    const owner = page.locator('select[name="ownerId"]');
    const firstOwner = await owner.locator("option").first().getAttribute("value");
    if (firstOwner) await owner.selectOption(firstOwner);

    await page.getByRole("button", { name: /create/i }).click();
    await expect(page).toHaveURL(/\/projects\/[A-Z0-9]+/i, { timeout: 15_000 });
    const body = await page.locator("body").innerText();
    expect(body).not.toMatch(/couldn.?t load/i);
    expect(errors).toEqual([]);
  });

  test("create task from localhost does not 403", async ({ page }) => {
    test.skip(test.info().project.name === "mobile-390", "desktop");
    const errors = trackPost403(page);
    await signIn(page);
    await page.goto("/tasks/new");
    await expect(page.getByRole("heading", { level: 1, name: /new task/i })).toBeVisible({
      timeout: 15_000,
    });

    const stamp = `OriginTask ${Date.now()}`;
    await page.locator('input[name="title"]').fill(stamp);
    const dept = page.locator('select[name="departmentId"]');
    const firstDept = await dept.locator("option").first().getAttribute("value");
    if (firstDept) await dept.selectOption(firstDept);
    const cat = page.locator('select[name="categoryId"]');
    const firstCat = await cat.locator("option").first().getAttribute("value");
    if (firstCat) await cat.selectOption(firstCat);

    await page.getByRole("button", { name: /create task/i }).click();
    await expect(page).toHaveURL(/\/tasks\/[A-Z0-9]+/i, { timeout: 15_000 });
    const body = await page.locator("body").innerText();
    expect(body).not.toMatch(/couldn.?t load/i);
    expect(errors).toEqual([]);
  });

  test("quick add task from localhost does not 403", async ({ page }) => {
    test.skip(test.info().project.name === "mobile-390", "desktop");
    const errors = trackPost403(page);
    await signIn(page);
    await page.goto("/tasks");
    await expect(page.getByRole("heading", { level: 1, name: /tasks/i })).toBeVisible({
      timeout: 15_000,
    });

    const quick = page.locator('form input[name="title"]');
    await expect(quick).toBeVisible({ timeout: 10_000 });
    const stamp = `OriginQuick ${Date.now()}`;
    await quick.fill(stamp);
    await page.getByRole("button", { name: /^add$/i }).click();
    await expect(page).toHaveURL(/\/tasks\?.*drawer=/i, { timeout: 15_000 });
    const body = await page.locator("body").innerText();
    expect(body).not.toMatch(/couldn.?t load/i);
    expect(errors).toEqual([]);
  });
});
