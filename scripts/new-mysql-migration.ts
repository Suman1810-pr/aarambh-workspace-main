/**
 * Creates a new MySQL migration folder using prisma migrate diff (offline).
 * Usage: npm run db:migration:new -- <name>
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const name = process.argv[2];
if (!name || !/^[a-z0-9_]+$/i.test(name)) {
  console.error("Usage: npm run db:migration:new -- <snake_case_name>");
  process.exit(1);
}

const snapshotDir = path.join(root, "prisma", "schema-snapshots");
const migrationsDir = path.join(root, "prisma", "migrations");
const currentSchema = path.join(root, "prisma", "schema.prisma");
fs.mkdirSync(snapshotDir, { recursive: true });
fs.mkdirSync(migrationsDir, { recursive: true });

const snapshots = fs
  .readdirSync(snapshotDir)
  .filter((f) => f.endsWith(".prisma"))
  .sort();
const lastSnapshot = snapshots.length
  ? path.join(snapshotDir, snapshots[snapshots.length - 1]!)
  : null;

const stamp = new Date()
  .toISOString()
  .replace(/[-:TZ.]/g, "")
  .slice(0, 14);
const folder = `${stamp}_${name}`;
const migrationPath = path.join(migrationsDir, folder);
fs.mkdirSync(migrationPath);

const emptySchema = path.join(root, "prisma", "_empty.prisma");
if (!lastSnapshot) {
  fs.writeFileSync(
    emptySchema,
    `generator client {\n  provider = "prisma-client"\n  output   = "../generated/prisma"\n}\n\ndatasource db {\n  provider = "mysql"\n}\n`,
  );
}

const fromSchema = lastSnapshot ?? emptySchema;
const sql = execFileSync(
  "npx",
  [
    "prisma",
    "migrate",
    "diff",
    "--from-schema",
    fromSchema,
    "--to-schema",
    currentSchema,
    "--script",
  ],
  { cwd: root, encoding: "utf8" },
);

fs.writeFileSync(path.join(migrationPath, "migration.sql"), sql);
const nextSnapshot = path.join(snapshotDir, `${folder}.prisma`);
fs.copyFileSync(currentSchema, nextSnapshot);
if (fs.existsSync(emptySchema)) fs.unlinkSync(emptySchema);

console.log(`Created prisma/migrations/${folder}/migration.sql`);
console.log(`Snapshot: prisma/schema-snapshots/${folder}.prisma`);
