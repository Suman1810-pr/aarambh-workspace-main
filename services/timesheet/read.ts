import { prisma } from "@/lib/prisma";
import { can, type AuthUser } from "@/lib/permissions/can";
import { AppError, notFound } from "@/lib/errors";
import { COMPANY_TZ, weekStartMonday } from "@/lib/time/segments";
import { getTask } from "@/services/task/crud";

export async function getWeekTimesheet(
  user: AuthUser,
  opts?: { employeeId?: string; weekStart?: Date },
) {
  const targetEmployeeId = opts?.employeeId ?? user.employeeId;
  if (!targetEmployeeId) {
    throw new AppError("NO_EMPLOYEE", "Employee required", 400);
  }

  const employee = await prisma.employee.findUnique({ where: { id: targetEmployeeId } });
  if (!employee) throw notFound();

  const allowed = can(user, "timesheet:read", {
    ownerEmployeeId: targetEmployeeId,
    departmentId: employee.departmentId,
    isSelf: targetEmployeeId === user.employeeId,
  });
  if (!allowed) throw notFound();

  const weekStart = opts?.weekStart ?? weekStartMonday(new Date(), COMPANY_TZ);

  const timesheet = await prisma.timesheet.findUnique({
    where: {
      employeeId_weekStart: { employeeId: targetEmployeeId, weekStart },
    },
    include: {
      entries: {
        orderBy: [{ workDate: "asc" }, { startAt: "asc" }],
        include: { task: true, timeCategory: true },
      },
      employee: true,
    },
  });

  return {
    weekStart,
    timesheet,
    employee,
  };
}

/** Task-scoped timesheet rows for drawer / detail Time tab. Requires task:read. */
export async function listTimesheetEntriesForTask(user: AuthUser, taskId: string) {
  await getTask(user, taskId);

  const entries = await prisma.timesheetEntry.findMany({
    where: { taskId },
    orderBy: [{ workDate: "desc" }, { startAt: "desc" }],
    take: 50,
    include: {
      timeCategory: { select: { name: true } },
      timesheet: { select: { status: true } },
      employee: { select: { fullName: true } },
    },
  });

  return entries.map((e) => ({
    id: e.id,
    workDate: e.workDate,
    source: e.source,
    description: e.description,
    durationHours: e.durationHours.toString(),
    sheetStatus: e.timesheet.status,
    categoryName: e.timeCategory.name,
    employeeName: e.employee.fullName,
  }));
}
