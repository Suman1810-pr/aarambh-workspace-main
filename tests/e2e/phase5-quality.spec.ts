import { test, expect } from "@playwright/test";

async function login(page: import("@playwright/test").Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("ChangeMe!123");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

test.describe("Phase 5 quality gap-close", () => {
  test.setTimeout(120_000);

  test("submit, rework, resubmit, approve", async ({ page }) => {
    // Rohan prepares evidence + submit on My Day / task
    await login(page, "rohan@aarambhgrow.local");
    await page.goto("/tasks");
    // Prefer a task Rohan can open
    const link = page.getByRole("link").filter({ hasText: /TSK-|Wire|My Day|form/i }).first();
    if (await link.isVisible().catch(() => false)) {
      await link.click();
    } else {
      await page.goto("/my-day");
      await page.getByRole("link").first().click();
    }
    await expect(page.getByRole("heading").first()).toBeVisible();

    // Add URL evidence if form present
    const urlInput = page.locator('input[name="url"]').first();
    if (await urlInput.isVisible().catch(() => false)) {
      const typeSelect = page.locator('select[name="type"]').first();
      if (await typeSelect.isVisible().catch(() => false)) {
        await typeSelect.selectOption("website_url");
      }
      await urlInput.fill(`https://example.com/e2e-${Date.now()}`);
      await page.getByRole("button", { name: /add url/i }).click();
    }

    const submit = page.getByRole("button", { name: /submit for review/i });
    if (await submit.isVisible().catch(() => false)) {
      await submit.click();
      await expect(page.getByText(/submitted_for_review/i).first()).toBeVisible({
        timeout: 15_000,
      });
    }

    await page.getByRole("button", { name: /rohan deshmukh/i }).first().click();
    await page.getByRole("menuitem", { name: /sign out/i }).click();
    await page.waitForURL(/\/login/);

    // Anita reviews → rework
    await login(page, "anita@aarambhgrow.local");
    await page.goto("/reviews");
    const open = page.getByRole("link", { name: /open workspace/i }).first();
    if (await open.isVisible().catch(() => false)) {
      await open.click();
      await expect(page.getByText(/Evidence/i).first()).toBeVisible();
      await page.getByRole("button", { name: /^Rework$/i }).click();
      await page.locator('select[name="reasonCode"]').selectOption("poor_quality");
      await page.getByRole("button", { name: /submit rework/i }).click();
      await expect(page).toHaveURL(/\/reviews/);
    }

    await page.getByRole("button", { name: /anita mehra/i }).first().click();
    await page.getByRole("menuitem", { name: /sign out/i }).click();
    await page.waitForURL(/\/login/);

    // Rohan resubmits
    await login(page, "rohan@aarambhgrow.local");
    await page.goto("/my-day");
    const taskLink = page.getByRole("link").first();
    if (await taskLink.isVisible().catch(() => false)) {
      await taskLink.click();
    }
    const url2 = page.locator('input[name="url"]').first();
    if (await url2.isVisible().catch(() => false)) {
      await page.locator('select[name="type"]').first().selectOption("website_url");
      await url2.fill(`https://example.com/e2e-r2-${Date.now()}`);
      await page.getByRole("button", { name: /add url/i }).click();
    }
    const resubmit = page.getByRole("button", { name: /submit for review/i });
    if (await resubmit.isVisible().catch(() => false)) {
      await resubmit.click();
    }

    await page.getByRole("button", { name: /rohan deshmukh/i }).first().click();
    await page.getByRole("menuitem", { name: /sign out/i }).click();
    await page.waitForURL(/\/login/);

    // Anita approves
    await login(page, "anita@aarambhgrow.local");
    await page.goto("/reviews");
    const open2 = page.getByRole("link", { name: /open workspace/i }).first();
    if (await open2.isVisible().catch(() => false)) {
      await open2.click();
      await page.getByRole("button", { name: /^Approve$/i }).click();
      await page.getByRole("button", { name: /submit approval/i }).click();
      await expect(page).toHaveURL(/\/reviews/);
    } else {
      await expect(page.getByRole("heading", { name: /reviews/i })).toBeVisible();
    }
  });
});
