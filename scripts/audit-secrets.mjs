#!/usr/bin/env node
/**
 * Lightweight secret scan — fails on high-confidence patterns in tracked source.
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const patterns = [
  { name: "aws_key", re: /AKIA[0-9A-Z]{16}/ },
  { name: "private_key", re: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: "generic_password_assign", re: /password\s*=\s*['\"][^'\"]{12,}['\"]/i },
  { name: "auth_secret_literal", re: /AUTH_SECRET\s*=\s*['\"][^'\"]{16,}['\"]/ },
];

const skip = new Set([
  "package-lock.json",
  "docs/phases/ui-audit/a11y-results.json",
]);

const SKIP_DIRS = new Set(["node_modules", ".next", "generated", ".data", "dist", ".git"]);
const SCAN_EXTS = new Set([".ts", ".tsx", ".js", ".mjs", ".md", ".json", ".sh"]);

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const rel = path.posix.join(dir === "." ? "" : dir.replace(/\\/g, "/"), entry.name);
    if (entry.isDirectory()) {
      walkFiles(path.join(dir, entry.name), out);
    } else if (entry.isFile() && SCAN_EXTS.has(path.extname(entry.name))) {
      out.push(rel);
    }
  }
  return out;
}

function listFiles() {
  try {
    const fromGit = execSync("git ls-files", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      .split(/\r?\n/)
      .filter(Boolean);
    if (fromGit.length > 0) return fromGit;
  } catch {
    /* fall through */
  }
  return walkFiles(".");
}

const files = listFiles();

const hits = [];
for (const file of files) {
  if (skip.has(file) || file.startsWith("node_modules/") || file.includes(".env")) continue;
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    continue;
  }
  for (const p of patterns) {
    if (p.re.test(text)) hits.push({ file, name: p.name });
  }
}

if (hits.length) {
  console.error("Secret scan FAIL:");
  for (const h of hits) console.error(`  ${h.name}: ${h.file}`);
  process.exit(1);
}
console.log(`Secret scan OK (${files.length} files)`);
