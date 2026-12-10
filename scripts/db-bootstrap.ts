/**
 * Production bootstrap: roles, permissions, leave types, time categories,
 * KPI catalog — NO demo users/employees/passwords.
 *
 * Usage: npm run db:bootstrap
 * Then:  npm run admin:create -- <email> <password>
 */
import "dotenv/config";
import path from "node:path";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../generated/prisma/client";
import { newId } from "../lib/id";
import { PERMISSIONS, ROLE_MATRIX, type RoleKey } from "../lib/permissions/keys";
import { mariaPoolConfig } from "../lib/prisma-mariadb";

const provider = process.env.DATABASE_PROVIDER || "sqlite";
const databaseUrl = process.env.DATABASE_URL || "file:./prisma/dev.db";
const prisma =
  provider === "sqlite"
    ? new PrismaClient({
        adapter: new PrismaBetterSqlite3({
          url: databaseUrl.startsWith("file:")
            ? path.resolve(process.cwd(), databaseUrl.replace(/^file:/, ""))
            : databaseUrl,
        }),
      })
    : new PrismaClient({ adapter: new PrismaMariaDb(mariaPoolConfig(databaseUrl)) });

const ROLE_NAMES: Record<RoleKey, string> = {
  super_admin: "Super Admin",
  management: "Management",
  team_leader: "Team Leader",
  employee: "Employee",
};

async function bootstrap() {
  console.log(`Bootstrap (provider=${provider}) — catalog only, no demo data`);

  for (const key of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key },
      create: { id: newId(), key },
      update: {},
    });
  }

  const permissionIds = new Map(
    (await prisma.permission.findMany()).map((p) => [p.key, p.id]),
  );

  for (const key of Object.keys(ROLE_NAMES) as RoleKey[]) {
    const row = await prisma.role.upsert({
      where: { key },
      create: { id: newId(), key, name: ROLE_NAMES[key], isSystem: true },
      update: { name: ROLE_NAMES[key] },
    });
    await prisma.rolePermission.deleteMany({ where: { roleId: row.id } });
    for (const [perm, scope] of Object.entries(ROLE_MATRIX[key])) {
      const permissionId = permissionIds.get(perm);
      if (!permissionId || !scope) continue;
      await prisma.rolePermission.create({
        data: { roleId: row.id, permissionId, scope },
      });
    }
  }

  const leaveTypes = [
    { key: "casual", isPaid: true, halfDayAllowed: true, documentRequired: false, accrual: "12" },
    { key: "sick", isPaid: true, halfDayAllowed: true, documentRequired: true, accrual: "6" },
    { key: "unpaid", isPaid: false, halfDayAllowed: true, documentRequired: false, accrual: null },
  ];
  for (const lt of leaveTypes) {
    await prisma.leaveType.upsert({
      where: { key: lt.key },
      create: {
        id: newId(),
        key: lt.key,
        isPaid: lt.isPaid,
        halfDayAllowed: lt.halfDayAllowed,
        documentRequired: lt.documentRequired,
        accrualDaysPerYear: lt.accrual,
      },
      update: {
        isPaid: lt.isPaid,
        halfDayAllowed: lt.halfDayAllowed,
        documentRequired: lt.documentRequired,
        accrualDaysPerYear: lt.accrual,
      },
    });
  }

  const categories = [
    { key: "task_work", name: "Task work", isProductive: true, requiresTask: true },
    { key: "meeting", name: "Meeting", isProductive: true, requiresTask: false },
    { key: "admin", name: "Admin", isProductive: false, requiresTask: false },
    { key: "break", name: "Break", isProductive: false, requiresTask: false },
  ];
  for (const c of categories) {
    await prisma.timeCategory.upsert({
      where: { key: c.key },
      create: { id: newId(), ...c },
      update: {
        name: c.name,
        isProductive: c.isProductive,
        requiresTask: c.requiresTask,
      },
    });
  }

  const kpis = [
    {
      key: "task_target",
      name: "Task target",
      slot: "output",
      source: "tasks",
      direction: "higher",
      normMin: "0",
      normMax: "100",
    },
    {
      key: "quality_score",
      name: "Quality score",
      slot: "quality",
      source: "reviews",
      direction: "higher",
      normMin: "0",
      normMax: "100",
    },
    {
      key: "deadline_adherence",
      name: "Deadline adherence",
      slot: "timeliness",
      source: "tasks",
      direction: "higher",
      normMin: "0",
      normMax: "100",
    },
    {
      key: "communication",
      name: "Communication",
      slot: "soft",
      source: "manager_rating",
      direction: "higher",
      normMin: "1",
      normMax: "5",
    },
  ];
  for (const k of kpis) {
    await prisma.kPIDefinition.upsert({
      where: { key: k.key },
      create: {
        id: newId(),
        key: k.key,
        name: k.name,
        slot: k.slot,
        source: k.source,
        direction: k.direction,
        normMin: k.normMin,
        normMax: k.normMax,
        minSample: 0,
        formulaVersion: "v1",
        isActive: true,
      },
      update: {
        name: k.name,
        isActive: true,
        formulaVersion: "v1",
      },
    });
  }

  await prisma.systemSetting.upsert({
    where: { key: "timer.maxOpenHours" },
    create: { key: "timer.maxOpenHours", value: 10, version: 1 },
    update: { value: 10 },
  });
  await prisma.systemSetting.upsert({
    where: { key: "timesheet.expectedDailyHours" },
    create: { key: "timesheet.expectedDailyHours", value: 8, version: 1 },
    update: { value: 8 },
  });

  console.log("Bootstrap complete. Next:");
  console.log("  npm run admin:create -- <email> <password>");
}

bootstrap()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
