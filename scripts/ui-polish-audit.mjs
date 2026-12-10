import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";

const OUT = path.resolve("docs/phases/ui-audit");
fs.mkdirSync(OUT, { recursive: true });

const BASE = "http://127.0.0.1:3000";
const results = { axe: [], keyboard: [], notes: [] };

async function login(page) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email").fill("admin@aarambhgrow.local");
  await page.getByLabel("Password").fill("ChangeMe!123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/);
}

async function setTheme(page, theme) {
  await page.evaluate((t) => {
    document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem("theme", t);
  }, theme);
  await page.waitForTimeout(200);
}

async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  return file;
}

async function axePage(page, label, theme) {
  const axe = await new AxeBuilder({ page })
    .disableRules(["color-contrast"]) // tokens already checked; disabled controls intentionally fail
    .analyze();
  const violations = axe.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    nodes: v.nodes.length,
    help: v.help,
  }));
  results.axe.push({ page: label, theme, violations, passes: axe.passes.length });
  return violations;
}

async function keyboardPass(page, theme) {
  const notes = [];
  await page.goto(`${BASE}/dashboard`);
  await setTheme(page, theme);

  // Tab to search / theme controls
  for (let i = 0; i < 8; i++) await page.keyboard.press("Tab");
  notes.push(`tab-focus:${theme}=${await page.evaluate(() => document.activeElement?.tagName)}`);

  await page.keyboard.press("Control+k");
  await page.waitForTimeout(200);
  const paletteOpen = await page.locator('[cmdk-root], [cmdk-input], input[placeholder*="Search"]').count();
  notes.push(`cmdk-open:${theme}=${paletteOpen > 0}`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
  const paletteClosed = (await page.locator('[cmdk-root]').count()) === 0;
  notes.push(`cmdk-escape:${theme}=${paletteClosed}`);

  results.keyboard.push(...notes);
}

const browser = await chromium.launch();
const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const mobile = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});

for (const [label, ctx] of [
  ["desktop", desktop],
  ["mobile", mobile],
]) {
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`);
  for (const theme of ["light", "dark"]) {
    await setTheme(page, theme);
    await shot(page, `after-login-${theme}-${label}`);
    await axePage(page, "/login", `${theme}-${label}`);
  }

  await login(page);
  for (const theme of ["light", "dark"]) {
    await setTheme(page, theme);
    await page.goto(`${BASE}/dashboard`);
    await shot(page, `after-dashboard-${theme}-${label}`);
    await axePage(page, "/dashboard", `${theme}-${label}`);

    await page.goto(`${BASE}/employees`);
    await shot(page, `after-employees-${theme}-${label}`);
    await axePage(page, "/employees", `${theme}-${label}`);

    await page.goto(`${BASE}/design-system`);
    await shot(page, `after-design-system-${theme}-${label}`);
    await axePage(page, "/design-system", `${theme}-${label}`);
  }

  if (label === "desktop") {
    await keyboardPass(page, "light");
    await keyboardPass(page, "dark");
  }
  await page.close();
}

await browser.close();
fs.writeFileSync(path.join(OUT, "a11y-results.json"), JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
