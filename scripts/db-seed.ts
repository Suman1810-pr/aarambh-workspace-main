import "dotenv/config";
import { spawnSync } from "node:child_process";

const provider = process.env.DATABASE_PROVIDER || "sqlite";
const config =
  provider === "mysql" ? "prisma.config.ts" : "prisma.sqlite.config.ts";

const result = spawnSync(
  "npx",
  ["prisma", "db", "seed", "--config", config],
  { stdio: "inherit", shell: process.platform === "win32" },
);

process.exit(result.status ?? 1);
