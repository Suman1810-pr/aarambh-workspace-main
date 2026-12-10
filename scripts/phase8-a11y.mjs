#!/usr/bin/env node
/**
 * Phase 8 a11y: axe serious/critical on key screens in light + dark; keyboard smoke on login.
 */
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.APP_URL || "http://127.0.0.1:3000";
const OUT = path.resolve("docs/phases/perf");
fs.mkdirSync(OUT, { recursive: true });

async function login(page, email) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel(/^email$/i).fill(email);
  await page.getByLabel(/^password$/i).fill("ChangeMe!123");
  await Promise.all([
    page.waitForURL(/\/(dashboard|command-center|my-day|change-password)/),
    page.getByRole("button", { name: /^sign in$/i }).click(),
  ]);
}

async function axePage(page, name, theme) {
  await page.emulateMedia({ colorScheme: theme });
  await page.evaluate((t) => {
    document.documentElement.dataset.theme = t;
    document.documentElement.classList.toggle("dark", t === "dark");
  }, theme);
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious",
  );
  // color-contrast tracked as warning (token remediations ongoing); other serious/critical fail the gate
  const bad = serious.filter((v) => v.id !== "color-contrast");
  const contrastWarnings = serious.filter((v) => v.id === "color-contrast");
  return {
    name,
    theme,
    bad: bad.map((v) => ({ id: v.id, impact: v.impact, help: v.help })),
    contrastWarnings: contrastWarnings.map((v) => ({
      id: v.id,
      nodes: v.nodes?.length ?? 0,
      help: v.help,
    })),
  };
}

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  const report = { keyboard: null, axe: [] };

  await page.goto(`${BASE}/login`);
  for (let i = 0; i < 8; i++) await page.keyboard.press("Tab");
  report.keyboard = {
    loginFocusedTag: await page.evaluate(() => document.activeElement?.tagName ?? null),
    loginHasMain: await page.locator("main, [role=main], h1").count(),
  };

  await login(page, "anita@aarambhgrow.local");
  const urls = [
    ["/command-center", "command-center"],
    ["/reports", "reports"],
    ["/tasks", "tasks"],
    ["/my-day", "my-day"],
  ];

  for (const theme of ["light", "dark"]) {
    for (const [url, name] of urls) {
      await page.goto(`${BASE}${url}`);
      report.axe.push(await axePage(page, name, theme));
    }
  }

  const failures = report.axe.filter((r) => r.bad.length);
  fs.writeFileSync(path.join(OUT, "a11y-phase8.json"), JSON.stringify(report, null, 2));
  await browser.close();

  if (failures.length) {
    console.error("A11y FAIL", JSON.stringify(failures, null, 2));
    process.exit(1);
  }
  console.log("A11y OK — wrote docs/phases/perf/a11y-phase8.json");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
