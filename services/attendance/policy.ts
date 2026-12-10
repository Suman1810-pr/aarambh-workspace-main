import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";
import { withAudit } from "@/lib/audit";
import { can, type AuthUser } from "@/lib/permissions/can";
import { AppError, forbidden, notFound } from "@/lib/errors";
import type { PolicySnapshot } from "@/lib/attendance/status";
import type { Prisma } from "@/generated/prisma/client";

export function toPolicySnapshot(row: {
  startTime: string;
  endTime: string;
  graceMinutes: number;
  breakMinutes: number;
  halfDayThresholdHours: Prisma.Decimal | number | string;
  weekdays: unknown;
}): PolicySnapshot {
  const weekdays = Array.isArray(row.weekdays)
    ? (row.weekdays as number[])
    : [1, 2, 3, 4, 5, 6];
  return {
    startTime: row.startTime,
    endTime: row.endTime,
    graceMinutes: row.graceMinutes,
    breakMinutes: row.breakMinutes,
    halfDayThresholdHours: Number(row.halfDayThresholdHours),
    weekdays,
  };
}

/** Policy effective for a workDate (UTC midnight calendar day). */
export async function getPolicyForDate(workDate: Date) {
  const row = await prisma.attendancePolicy.findFirst({
    where: {
      effectiveFrom: { lte: workDate },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: workDate } }],
    },
    orderBy: [{ effectiveFrom: "desc" }, { version: "desc" }],
  });
  return row;
}

export async function listPolicies(user: AuthUser) {
  if (!can(user, "policy:manage") && !can(user, "attendance:read")) throw forbidden();
  return prisma.attendancePolicy.findMany({
    orderBy: [{ effectiveFrom: "desc" }, { version: "desc" }],
  });
}

export async function createPolicyVersion(
  user: AuthUser,
  input: {
    effectiveFrom: Date;
    effectiveTo?: Date | null;
    startTime: string;
    endTime: string;
    expectedHours: number;
    graceMinutes: number;
    breakMinutes: number;
    halfDayThresholdHours: number;
    weekdays: number[];
    lateRules?: unknown;
  },
) {
  if (!can(user, "policy:manage")) throw forbidden();
  const latest = await prisma.attendancePolicy.findFirst({
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;

  // Close prior open-ended policy the day before new effectiveFrom
  if (latest && !latest.effectiveTo) {
    const dayBefore = new Date(input.effectiveFrom);
    dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);
    if (dayBefore.getTime() >= latest.effectiveFrom.getTime()) {
      await prisma.attendancePolicy.update({
        where: { id: latest.id },
        data: { effectiveTo: dayBefore },
      });
    }
  }

  const id = newId();
  await withAudit(
    {
      actorUserId: user.id,
      action: "attendance_policy.create",
      entityType: "AttendancePolicy",
      entityId: id,
      after: { ...input, version },
    },
    async (tx) => {
      await tx.attendancePolicy.create({
        data: {
          id,
          effectiveFrom: input.effectiveFrom,
          effectiveTo: input.effectiveTo ?? null,
          startTime: input.startTime,
          endTime: input.endTime,
          expectedHours: input.expectedHours,
          graceMinutes: input.graceMinutes,
          breakMinutes: input.breakMinutes,
          halfDayThresholdHours: input.halfDayThresholdHours,
          weekdays: input.weekdays,
          lateRules: input.lateRules as Prisma.InputJsonValue | undefined,
          version,
        },
      });
    },
  );
  return prisma.attendancePolicy.findUniqueOrThrow({ where: { id } });
}

export async function listHolidays(user: AuthUser, year?: number) {
  if (!can(user, "policy:manage") && !can(user, "attendance:read") && !can(user, "leave:read")) {
    throw forbidden();
  }
  const where =
    year != null
      ? {
          holidayDate: {
            gte: new Date(Date.UTC(year, 0, 1)),
            lt: new Date(Date.UTC(year + 1, 0, 1)),
          },
        }
      : {};
  return prisma.holiday.findMany({ where, orderBy: { holidayDate: "asc" } });
}

export async function upsertHoliday(
  user: AuthUser,
  input: { holidayDate: Date; name: string; isOptional?: boolean },
) {
  if (!can(user, "policy:manage")) throw forbidden();
  const existing = await prisma.holiday.findFirst({
    where: { holidayDate: input.holidayDate, name: input.name },
  });
  if (existing) {
    return prisma.holiday.update({
      where: { id: existing.id },
      data: { isOptional: input.isOptional ?? false },
    });
  }
  const id = newId();
  await withAudit(
    {
      actorUserId: user.id,
      action: "holiday.create",
      entityType: "Holiday",
      entityId: id,
      after: input,
    },
    async (tx) => {
      await tx.holiday.create({
        data: {
          id,
          holidayDate: input.holidayDate,
          name: input.name,
          isOptional: input.isOptional ?? false,
        },
      });
    },
  );
  return prisma.holiday.findUniqueOrThrow({ where: { id } });
}

export async function deleteHoliday(user: AuthUser, id: string) {
  if (!can(user, "policy:manage")) throw forbidden();
  const row = await prisma.holiday.findUnique({ where: { id } });
  if (!row) throw notFound();
  await withAudit(
    {
      actorUserId: user.id,
      action: "holiday.delete",
      entityType: "Holiday",
      entityId: id,
      before: row,
    },
    async (tx) => {
      await tx.holiday.delete({ where: { id } });
    },
  );
}

export async function listSpecialWorkingDays(user: AuthUser) {
  if (!can(user, "policy:manage") && !can(user, "attendance:read")) throw forbidden();
  return prisma.specialWorkingDay.findMany({ orderBy: { workDate: "asc" } });
}

export async function upsertSpecialWorkingDay(
  user: AuthUser,
  input: { workDate: Date; note?: string },
) {
  if (!can(user, "policy:manage")) throw forbidden();
  const existing = await prisma.specialWorkingDay.findUnique({
    where: { workDate: input.workDate },
  });
  if (existing) {
    return prisma.specialWorkingDay.update({
      where: { id: existing.id },
      data: { note: input.note },
    });
  }
  const id = newId();
  await prisma.specialWorkingDay.create({
    data: { id, workDate: input.workDate, note: input.note },
  });
  return prisma.specialWorkingDay.findUniqueOrThrow({ where: { id } });
}

export async function deleteSpecialWorkingDay(user: AuthUser, id: string) {
  if (!can(user, "policy:manage")) throw forbidden();
  const row = await prisma.specialWorkingDay.findUnique({ where: { id } });
  if (!row) throw notFound();
  await prisma.specialWorkingDay.delete({ where: { id } });
}

export async function holidayYmdsInRange(from: Date, to: Date): Promise<Set<string>> {
  const rows = await prisma.holiday.findMany({
    where: { holidayDate: { gte: from, lte: to } },
    select: { holidayDate: true },
  });
  return new Set(rows.map((r) => r.holidayDate.toISOString().slice(0, 10)));
}

export async function specialWorkingYmdsInRange(from: Date, to: Date): Promise<Set<string>> {
  const rows = await prisma.specialWorkingDay.findMany({
    where: { workDate: { gte: from, lte: to } },
    select: { workDate: true },
  });
  return new Set(rows.map((r) => r.workDate.toISOString().slice(0, 10)));
}

export function assertNoClientTimestamp(value: unknown) {
  if (value != null && value !== "") {
    throw new AppError("NO_CLIENT_TIME", "Client timestamps are not accepted", 400);
  }
}
