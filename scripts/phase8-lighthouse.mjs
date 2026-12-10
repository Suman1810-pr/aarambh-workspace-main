#!/usr/bin/env node
/**
 * Phase 8 Lighthouse on key screens (local prod server). Soft budgets: LCP < 2s, CLS < 0.1.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BASE = process.env.APP_URL || "http://127.0.0.1:3000";
const OUT = path.join(ROOT, "docs/phases/perf");
fs.mkdirSync(OUT, { recursive: true });

const PAGES = [
  { path: "/login", name: "login" },
  { path: "/command-center", name: "command-center" },
  { path: "/reports", name: "reports" },
];

function runLh(url, outJson) {
  return new Promise((resolve, reject) => {
    const args = [
      "lighthouse",
      url,
      "--quiet",
      "--chrome-flags=--headless --no-sandbox",
      "--only-categories=performance",
      "--output=json",
      `--output-path=${outJson}`,
    ];
    const child = spawn("npx", args, { cwd: ROOT, stdio: "inherit", shell: false });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`lh exit ${code}`))));
  });
}

async function main() {
  const summary = [];
  for (const p of PAGES) {
    const outJson = path.join(OUT, `lh-${p.name}.json`);
    try {
      await runLh(`${BASE}${p.path}`, outJson);
      const raw = JSON.parse(fs.readFileSync(outJson, "utf8"));
      const lcp = raw.audits?.["largest-contentful-paint"]?.numericValue ?? null;
      const cls = raw.audits?.["cumulative-layout-shift"]?.numericValue ?? null;
      const score = raw.categories?.performance?.score ?? null;
      summary.push({
        name: p.name,
        lcpMs: lcp,
        cls,
        score,
        lcpOk: lcp == null || lcp < 2000,
        clsOk: cls == null || cls < 0.1,
      });
    } catch (e) {
      summary.push({ name: p.name, error: String(e) });
    }
  }
  fs.writeFileSync(path.join(OUT, "lighthouse-summary.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  const hardFail = summary.some((s) => s.error);
  if (hardFail) process.exit(1);
  console.log("Lighthouse summary written (soft budgets recorded; login may be unauthenticated).");
}

main();
