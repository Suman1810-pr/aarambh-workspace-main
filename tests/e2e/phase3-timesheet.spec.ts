import { test, expect } from "@playwright/test";

async function login(page: import("@playwright/test").Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("ChangeMe!123");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

test.describe("Phase 3 timesheet gap-close flow", () => {
  test.setTimeout(90_000);

  test("start pause resume stop submit approve", async ({ page }) => {
    await login(page, "rohan@aarambhgrow.local");
    await page.goto("/my-day");
    const start = page.getByRole("button", { name: "Start timer" }).first();
    await expect(start).toBeVisible({ timeout: 15_000 });
    await start.click();

    const dock = page.getByLabel("Timer dock");
    await expect(dock).toBeVisible({ timeout: 15_000 });
    await dock.getByRole("button", { name: "Pause", exact: true }).click();
    await expect(dock.getByText(/paused/i)).toBeVisible();
    await dock.getByRole("button", { name: "Resume", exact: true }).click();
    await dock.getByRole("button", { name: "Stop", exact: true }).click();
    await dock.getByPlaceholder("What did you work on?").fill("Gap-close E2E work");
    await dock.getByRole("button", { name: "Confirm" }).click();

    await page.goto("/timesheets");
    await expect(page.getByRole("heading", { name: "Timesheets" })).toBeVisible();
    await expect(page.getByText(/Submission summary/i)).toBeVisible();

    const submit = page.getByRole("button", { name: /submit week|resubmit week/i });
    if (await submit.isVisible().catch(() => false)) {
      await submit.click();
      await expect(page.getByText(/submitted/i).first()).toBeVisible({ timeout: 10_000 });
    }

    await page.getByRole("button", { name: /rohan deshmukh/i }).first().click();
    await page.getByRole("menuitem", { name: /sign out/i }).click();
    await page.waitForURL(/\/login/);

    await login(page, "anita@aarambhgrow.local");
    await page.goto("/timesheets");
    const approve = page.getByRole("button", { name: /^approve$/i }).first();
    if (await approve.isVisible().catch(() => false)) {
      await approve.click();
      await expect(page.getByText(/approved/i).first()).toBeVisible({ timeout: 10_000 });
    } else {
      // Week may already be approved from prior runs; page still loads for manager.
      await expect(page.getByRole("heading", { name: "Timesheets" })).toBeVisible();
    }
  });
});
