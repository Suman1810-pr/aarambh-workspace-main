import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";
import { withAudit } from "@/lib/audit";
import { can, type AuthUser } from "@/lib/permissions/can";
import { AppError, forbidden, notFound } from "@/lib/errors";
import {
  computeAttendanceStatus,
  parseWorkDate,
  workDateToday,
  workDateYmd,
} from "@/lib/attendance/status";
import { getPolicyForDate, toPolicySnapshot } from "@/services/attendance/policy";
import type { Prisma } from "@/generated/prisma/client";

// re-export helper used by leave
export { workDateToday, workDateYmd, parseWorkDate };

async function loadDayContext(employeeId: string, workDate: Date) {
  const ymd = workDate.toISOString().slice(0, 10);
  const [policyRow, holiday, special, leave] = await Promise.all([
    getPolicyForDate(workDate),
    prisma.holiday.findFirst({ where: { holidayDate: workDate } }),
    prisma.specialWorkingDay.findUnique({ where: { workDate } }),
    prisma.leaveApplication.findFirst({
      where: {
        employeeId,
        status: "approved",
        startDate: { lte: workDate },
        endDate: { gte: workDate },
      },
    }),
  ]);

  let onLeaveFullDay = false;
  let onLeaveHalfDay = false;
  if (leave) {
    const startYmd = leave.startDate.toISOString().slice(0, 10);
    const endYmd = leave.endDate.toISOString().slice(0, 10);
    const isStart = ymd === startYmd;
    const isEnd = ymd === endYmd;
    if ((isStart && leave.startHalfDay) || (isEnd && leave.endHalfDay)) {
      onLeaveHalfDay = true;
    } else {
      onLeaveFullDay = true;
    }
  }

  return {
    policyRow,
    policy: policyRow ? toPolicySnapshot(policyRow) : null,
    isHoliday: Boolean(holiday),
    isSpecialWorkingDay: Boolean(special),
    onLeaveFullDay,
    onLeaveHalfDay,
  };
}

export async function recomputeAttendanceStatus(
  employeeId: string,
  workDate: Date,
  tx?: Prisma.TransactionClient,
) {
  const db = tx ?? prisma;
  const row = await db.attendance.findUnique({
    where: { employeeId_workDate: { employeeId, workDate } },
  });
  const ctx = await loadDayContext(employeeId, workDate);
  if (!ctx.policy) {
    return row;
  }

  const result = computeAttendanceStatus({
    workDate,
    policy: ctx.policy,
    isHoliday: ctx.isHoliday,
    isSpecialWorkingDay: ctx.isSpecialWorkingDay,
    onLeaveFullDay: ctx.onLeaveFullDay,
    onLeaveHalfDay: ctx.onLeaveHalfDay,
    checkInAt: row?.checkInAt ?? null,
    checkOutAt: row?.checkOutAt ?? null,
  });

  if (!row) {
    // Only materialize rows when there's something to record (leave/absent on working days etc.)
    if (
      result.status === "holiday" ||
      result.status === "weekly_off" ||
      (result.status === "absent" && !ctx.onLeaveFullDay && !ctx.onLeaveHalfDay)
    ) {
      // skip creating empty holiday/off/absent stubs unless leave
      if (!ctx.onLeaveFullDay && !ctx.onLeaveHalfDay) return null;
    }
    if (ctx.onLeaveFullDay || ctx.onLeaveHalfDay) {
      const id = newId();
      return db.attendance.create({
        data: {
          id,
          employeeId,
          workDate,
          status: result.status,
          lateMinutes: result.lateMinutes,
          workedHours: result.workedHours,
          missingCheckout: result.missingCheckout,
          policyId: ctx.policyRow?.id,
        },
      });
    }
    return null;
  }

  return db.attendance.update({
    where: { id: row.id },
    data: {
      status: result.status,
      lateMinutes: result.lateMinutes,
      workedHours: result.workedHours,
      missingCheckout: result.missingCheckout,
      policyId: ctx.policyRow?.id ?? row.policyId,
    },
  });
}

/** Flag prior open days missing checkout when employee next checks in. */
async function flagMissingCheckouts(employeeId: string, beforeDate: Date) {
  const open = await prisma.attendance.findMany({
    where: {
      employeeId,
      workDate: { lt: beforeDate },
      checkInAt: { not: null },
      checkOutAt: null,
      missingCheckout: false,
    },
  });
  for (const row of open) {
    await prisma.attendance.update({
      where: { id: row.id },
      data: { missingCheckout: true },
    });
  }
}

export async function checkIn(user: AuthUser) {
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Employee required", 400);
  if (!can(user, "attendance:check", { isSelf: true, ownerEmployeeId: user.employeeId })) {
    throw forbidden();
  }
  const now = new Date();
  const workDate = workDateToday(now);
  const existing = await prisma.attendance.findUnique({
    where: {
      employeeId_workDate: { employeeId: user.employeeId, workDate },
    },
  });
  if (existing?.checkInAt) {
    throw new AppError("ALREADY_CHECKED_IN", "Already checked in today", 409);
  }

  const policy = await getPolicyForDate(workDate);
  if (!policy) {
    throw new AppError("NO_POLICY", "No attendance policy for today", 400);
  }

  await flagMissingCheckouts(user.employeeId, workDate);

  const id = existing?.id ?? newId();
  await withAudit(
    {
      actorUserId: user.id,
      action: "attendance.check_in",
      entityType: "Attendance",
      entityId: id,
      after: { workDate, checkInAt: now },
    },
    async (tx) => {
      if (existing) {
        await tx.attendance.update({
          where: { id: existing.id },
          data: { checkInAt: now, policyId: policy.id },
        });
      } else {
        await tx.attendance.create({
          data: {
            id,
            employeeId: user.employeeId!,
            workDate,
            checkInAt: now,
            status: "present",
            policyId: policy.id,
          },
        });
      }
      await recomputeAttendanceStatus(user.employeeId!, workDate, tx);
    },
  );
  return prisma.attendance.findUniqueOrThrow({ where: { id } });
}

export async function checkOut(user: AuthUser) {
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Employee required", 400);
  if (!can(user, "attendance:check", { isSelf: true, ownerEmployeeId: user.employeeId })) {
    throw forbidden();
  }
  const now = new Date();
  const workDate = workDateToday(now);
  const row = await prisma.attendance.findUnique({
    where: {
      employeeId_workDate: { employeeId: user.employeeId, workDate },
    },
  });
  if (!row?.checkInAt) {
    throw new AppError("NOT_CHECKED_IN", "Check in first", 400);
  }
  if (row.checkOutAt) {
    throw new AppError("ALREADY_CHECKED_OUT", "Already checked out", 409);
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: "attendance.check_out",
      entityType: "Attendance",
      entityId: row.id,
      after: { checkOutAt: now },
    },
    async (tx) => {
      await tx.attendance.update({
        where: { id: row.id },
        data: { checkOutAt: now, missingCheckout: false },
      });
      await recomputeAttendanceStatus(user.employeeId!, workDate, tx);
    },
  );
  return prisma.attendance.findUniqueOrThrow({ where: { id: row.id } });
}

export async function getTodayAttendance(user: AuthUser) {
  if (!user.employeeId) return null;
  const workDate = workDateToday();
  return prisma.attendance.findUnique({
    where: {
      employeeId_workDate: { employeeId: user.employeeId, workDate },
    },
  });
}

export async function getMonthAttendance(user: AuthUser, year: number, month: number) {
  if (!user.employeeId) return [];
  if (!can(user, "attendance:read", { isSelf: true, ownerEmployeeId: user.employeeId })) {
    throw forbidden();
  }
  const from = new Date(Date.UTC(year, month - 1, 1));
  const to = new Date(Date.UTC(year, month, 0));
  return prisma.attendance.findMany({
    where: {
      employeeId: user.employeeId,
      workDate: { gte: from, lte: to },
    },
    orderBy: { workDate: "asc" },
  });
}

export async function requestCorrection(
  user: AuthUser,
  input: {
    workDate: Date;
    proposedCheckInAt?: Date | null;
    proposedCheckOutAt?: Date | null;
    reason: string;
  },
) {
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Employee required", 400);
  if (
    !can(user, "attendance_correction:request", {
      isSelf: true,
      ownerEmployeeId: user.employeeId,
    })
  ) {
    throw forbidden();
  }
  if (!input.reason.trim()) {
    throw new AppError("REASON_REQUIRED", "Reason required", 400);
  }

  let attendance = await prisma.attendance.findUnique({
    where: {
      employeeId_workDate: { employeeId: user.employeeId, workDate: input.workDate },
    },
  });
  if (!attendance) {
    const policy = await getPolicyForDate(input.workDate);
    const id = newId();
    attendance = await prisma.attendance.create({
      data: {
        id,
        employeeId: user.employeeId,
        workDate: input.workDate,
        status: "absent",
        policyId: policy?.id,
      },
    });
  }

  const pending = await prisma.attendanceCorrection.findFirst({
    where: { attendanceId: attendance.id, status: "pending" },
  });
  if (pending) {
    throw new AppError("PENDING_CORRECTION", "A correction is already pending", 409);
  }

  const id = newId();
  await withAudit(
    {
      actorUserId: user.id,
      action: "attendance_correction.request",
      entityType: "AttendanceCorrection",
      entityId: id,
      after: input,
    },
    async (tx) => {
      await tx.attendanceCorrection.create({
        data: {
          id,
          attendanceId: attendance!.id,
          employeeId: user.employeeId!,
          proposedCheckInAt: input.proposedCheckInAt ?? null,
          proposedCheckOutAt: input.proposedCheckOutAt ?? null,
          reason: input.reason.trim(),
          status: "pending",
        },
      });
    },
  );
  return prisma.attendanceCorrection.findUniqueOrThrow({ where: { id } });
}

export async function decideCorrection(
  user: AuthUser,
  input: { id: string; decision: "approved" | "rejected"; decisionNote?: string },
) {
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Decider needs employee", 400);
  const corr = await prisma.attendanceCorrection.findUnique({
    where: { id: input.id },
    include: { employee: true, attendance: true },
  });
  if (!corr) throw notFound();
  if (
    !can(user, "attendance_correction:approve", {
      departmentId: corr.employee.departmentId,
      ownerEmployeeId: corr.employeeId,
    })
  ) {
    throw forbidden();
  }
  if (corr.employeeId === user.employeeId) {
    throw new AppError("SELF_APPROVAL", "Cannot decide your own correction", 403);
  }
  if (corr.status !== "pending") {
    throw new AppError("INVALID_STATUS", "Not pending", 400);
  }
  if (input.decision === "rejected" && !input.decisionNote?.trim()) {
    throw new AppError("REASON_REQUIRED", "Rejection reason required", 400);
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: `attendance_correction.${input.decision}`,
      entityType: "AttendanceCorrection",
      entityId: corr.id,
      before: { status: corr.status },
      after: { status: input.decision },
    },
    async (tx) => {
      await tx.attendanceCorrection.update({
        where: { id: corr.id },
        data: {
          status: input.decision,
          decidedById: user.employeeId,
          decisionNote: input.decisionNote?.trim() || null,
        },
      });
      if (input.decision === "approved") {
        await tx.attendance.update({
          where: { id: corr.attendanceId },
          data: {
            checkInAt: corr.proposedCheckInAt ?? corr.attendance.checkInAt,
            checkOutAt: corr.proposedCheckOutAt ?? corr.attendance.checkOutAt,
            missingCheckout: false,
          },
        });
        await recomputeAttendanceStatus(corr.employeeId, corr.attendance.workDate, tx);
      }
    },
  );
  return prisma.attendanceCorrection.findUniqueOrThrow({ where: { id: corr.id } });
}

export async function listPendingCorrections(user: AuthUser) {
  if (!can(user, "attendance_correction:approve")) return [];
  const where =
    user.roleKey === "team_leader"
      ? {
          status: "pending" as const,
          employee: { departmentId: { in: user.ledDepartmentIds } },
        }
      : { status: "pending" as const };
  return prisma.attendanceCorrection.findMany({
    where,
    include: { employee: true, attendance: true },
    orderBy: { createdAt: "asc" },
  });
}

export async function listMyCorrections(user: AuthUser) {
  if (!user.employeeId) return [];
  return prisma.attendanceCorrection.findMany({
    where: { employeeId: user.employeeId },
    include: { attendance: true },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}

export async function getAttendanceReport(
  user: AuthUser,
  input: { year: number; month: number; departmentId?: string },
) {
  if (!can(user, "metrics:operational") && !can(user, "attendance:read")) {
    throw forbidden();
  }
  const from = new Date(Date.UTC(input.year, input.month - 1, 1));
  const to = new Date(Date.UTC(input.year, input.month, 0));

  const empWhere: Prisma.EmployeeWhereInput = {
    status: "active",
    deletedAt: null,
  };
  if (input.departmentId) empWhere.departmentId = input.departmentId;
  if (user.roleKey === "team_leader") {
    empWhere.departmentId = { in: user.ledDepartmentIds };
  }

  const employees = await prisma.employee.findMany({
    where: empWhere,
    select: { id: true, fullName: true, employeeCode: true, departmentId: true },
    orderBy: { fullName: "asc" },
  });

  const rows = await prisma.attendance.findMany({
    where: {
      employeeId: { in: employees.map((e) => e.id) },
      workDate: { gte: from, lte: to },
    },
  });

  const byEmp = new Map<string, typeof rows>();
  for (const r of rows) {
    const list = byEmp.get(r.employeeId) ?? [];
    list.push(r);
    byEmp.set(r.employeeId, list);
  }

  return employees.map((e) => {
    const list = byEmp.get(e.id) ?? [];
    const counts = {
      present: 0,
      late: 0,
      half_day: 0,
      absent: 0,
      on_leave: 0,
      weekly_off: 0,
      holiday: 0,
    };
    for (const r of list) {
      const k = r.status as keyof typeof counts;
      if (k in counts) counts[k] += 1;
    }
    return { employee: e, counts };
  });
}
