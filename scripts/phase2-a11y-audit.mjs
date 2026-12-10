import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";

const BASE = "http://127.0.0.1:3000";
const out = [];

async function signIn(page) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email").fill("anita@aarambhgrow.local");
  await page.getByLabel("Password").fill("ChangeMe!123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/);
}

async function axe(page, path, theme) {
  await page.goto(`${BASE}${path}`);
  await page.evaluate((t) => {
    document.documentElement.setAttribute("data-theme", t);
  }, theme);
  await page.waitForTimeout(200);
  const results = await new AxeBuilder({ page })
    .disableRules(["color-contrast"])
    .analyze();
  out.push({
    path,
    theme,
    violations: results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })),
  });
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
await signIn(page);
for (const theme of ["light", "dark"]) {
  await axe(page, "/projects", theme);
  await axe(page, "/tasks?view=table", theme);
  await axe(page, "/tasks?view=board", theme);
}
await browser.close();
fs.mkdirSync("docs/phases/ui-audit", { recursive: true });
fs.writeFileSync("docs/phases/ui-audit/phase2-a11y.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
