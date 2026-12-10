import { test, expect } from "@playwright/test";

async function login(page: import("@playwright/test").Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("ChangeMe!123");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** Next Monday at least `weeksAhead` weeks out (UTC YMD). */
function futureMonday(weeksAhead: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + weeksAhead * 7);
  const day = d.getUTCDay();
  const add = day === 0 ? 1 : day === 1 ? 0 : 8 - day;
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().slice(0, 10);
}

test.describe("Phase 7 attendance & leave gap-close", () => {
  test.setTimeout(120_000);

  test("check-in → apply leave → approve → heatmap/on-leave visible", async ({ page }) => {
    const start = futureMonday(80 + Math.floor(Date.now() / 60_000) % 40);
    const end = start;
    const [year, month] = start.split("-").map(Number);

    await login(page, "rohan@aarambhgrow.local");
    await page.goto("/my-day");
    await expect(page.getByRole("heading", { name: /my day/i })).toBeVisible();

    const checkIn = page.getByRole("button", { name: /^check in$/i });
    if (await checkIn.isVisible().catch(() => false)) {
      await checkIn.click();
      await expect(page.getByText(/checked in/i).first()).toBeVisible({ timeout: 15_000 });
    }

    await page.goto("/attendance");
    await expect(page.getByTestId("attendance-heatmap")).toBeVisible();

    await page.goto("/leave");
    await expect(page.getByTestId(/balance-ring-/).first()).toBeVisible();

    await page.locator('select[name="leaveTypeId"]').selectOption({ label: "casual" });
    await page.locator('input[name="startDate"]').fill(start);
    await page.locator('input[name="endDate"]').fill(end);
    await page.locator('input[name="reason"]').fill(`e2e leave ${start}`);
    await page.getByRole("button", { name: /submit application/i }).click();
    await expect(page).toHaveURL(/\/leave/);
    await expect(page.getByText(start).first()).toBeVisible({ timeout: 15_000 });

    await login(page, "anita@aarambhgrow.local");
    await page.goto("/leave");
    const inboxRow = page
      .locator("div.flex.flex-wrap")
      .filter({ hasText: start })
      .filter({ has: page.getByRole("button", { name: /^approve$/i }) })
      .first();
    await expect(inboxRow.getByRole("button", { name: /^approve$/i })).toBeVisible({
      timeout: 15_000,
    });
    await inboxRow.getByRole("button", { name: /^approve$/i }).click();

    await login(page, "rohan@aarambhgrow.local");
    await page.goto("/leave");
    await expect(page.getByText(start).first()).toBeVisible();
    await expect(page.getByText("approved").first()).toBeVisible({ timeout: 15_000 });

    await page.goto(`/attendance?year=${year}&month=${month}`);
    const heat = page.getByTestId("attendance-heatmap");
    await expect(heat).toBeVisible();
    await expect(heat.locator('[data-status="on_leave"]').first()).toBeVisible({
      timeout: 10_000,
    });

    await page.goto("/leave/team");
    await expect(page.getByTestId("team-leave-calendar")).toBeVisible();
  });
});
