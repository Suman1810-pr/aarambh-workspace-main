/**
 * Generates the Prisma client matching DATABASE_PROVIDER (defaulting to MySQL
 * when unset, e.g. in Vercel/CI builds).
 */
import "dotenv/config";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const require = createRequire(import.meta.url);

function hasPrismaCli() {
  try {
    require.resolve("prisma/package.json", { paths: [root] });
    return true;
  } catch {
    return false;
  }
}

if (process.env.npm_lifecycle_event === "postinstall" && !hasPrismaCli()) {
  process.exit(0);
}

function runNpm(script) {
  const cmd = process.platform === "win32" ? "cmd.exe" : "npm";
  const args = process.platform === "win32" ? ["/c", "npm", "run", script] : ["run", script];
  execFileSync(cmd, args, {
    cwd: root,
    stdio: "inherit",
  });
}

if (process.env.DATABASE_PROVIDER === "sqlite") {
  runNpm("db:schema:sqlite");
  runNpm("db:generate");
} else {
  runNpm("db:generate:prod");
}
