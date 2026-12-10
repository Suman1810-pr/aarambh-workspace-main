import { prisma } from "@/lib/prisma";
import { can, type AuthUser } from "@/lib/permissions/can";
import { getCommandCenter } from "@/services/dashboard/command-center";
import { listMyDayTasks } from "@/services/task/crud";
import { getTodayAttendance } from "@/services/attendance/crud";
import { getExpectedDailyHours } from "@/services/timesheet/actual-hours";
import { isProductiveCategory } from "@/lib/time/categories";
import { COMPANY_TZ, weekStartMonday } from "@/lib/time/segments";

/** Thin aggregator — reuses existing services only (no new business rules). */
export async function getMgmtHome(user: AuthUser) {
  const now = new Date();
  const from = weekStartMonday(now, COMPANY_TZ);
  const to = new Date(from.getTime() + 27 * 86_400_000);
  const cc = await getCommandCenter(user, { from, to });
  return {
    metrics: cc.metrics,
    needsAttention: {
      overdue: cc.needsAttention.overdueTasks.length,
      reviews: cc.needsAttention.reviewsWaiting,
      timesheets: cc.needsAttention.timesheetsPending,
      leave: cc.needsAttention.leavePending,
      appraisals: cc.needsAttention.appraisalsDue,
      atRisk: cc.needsAttention.atRiskDeadlines.length,
    },
  };
}

export async function getEmployeeHome(user: AuthUser) {
  if (!user.employeeId) return null;

  const [tasks, attendance, expected] = await Promise.all([
    listMyDayTasks(user),
    getTodayAttendance(user),
    getExpectedDailyHours(),
  ]);

  const sorted = [...tasks].sort((a, b) => {
    const prio = { urgent: 0, high: 1, medium: 2, low: 3 } as Record<string, number>;
    const pa = prio[a.priority] ?? 9;
    const pb = prio[b.priority] ?? 9;
    if (pa !== pb) return pa - pb;
    const da = a.currentDeadline?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const db = b.currentDeadline?.getTime() ?? Number.MAX_SAFE_INTEGER;
    return da - db;
  });

  const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: COMPANY_TZ });
  const [y, m, d] = todayKey.split("-").map(Number);
  const dayStart = new Date(Date.UTC(y!, m! - 1, d!));
  const dayEnd = new Date(dayStart.getTime() + 86_400_000 - 1);

  const [todayEntries, pendingLeave, pendingCorrections, pendingTimesheet] =
    await Promise.all([
      prisma.timesheetEntry.findMany({
        where: {
          employeeId: user.employeeId,
          workDate: { gte: dayStart, lte: dayEnd },
        },
        include: { timeCategory: true },
      }),
      prisma.leaveApplication.count({
        where: { employeeId: user.employeeId, status: "pending" },
      }),
      prisma.attendanceCorrection.count({
        where: { employeeId: user.employeeId, status: "pending" },
      }),
      prisma.timesheet.count({
        where: {
          employeeId: user.employeeId,
          status: { in: ["submitted", "correction_requested"] },
        },
      }),
    ]);

  const productiveToday = todayEntries
    .filter((e) => isProductiveCategory(e.timeCategory))
    .reduce((s, e) => s + Number(e.durationHours), 0);

  const upcoming = sorted
    .filter((t) => t.currentDeadline)
    .slice()
    .sort(
      (a, b) =>
        (a.currentDeadline?.getTime() ?? 0) - (b.currentDeadline?.getTime() ?? 0),
    )
    .slice(0, 5);

  return {
    taskCount: sorted.length,
    upcoming,
    attendance,
    expected,
    productiveToday,
    pendingLeave,
    pendingCorrections,
    pendingTimesheet,
  };
}

export function canSeeMgmtHome(user: AuthUser) {
  return can(user, "metrics:operational");
}
