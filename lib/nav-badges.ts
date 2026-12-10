import { prisma } from "@/lib/prisma";
import type { AuthUser } from "@/lib/permissions/can";
import { can } from "@/lib/permissions/can";
import type { NavBadgeKey } from "@/lib/nav";

export type NavBadges = Partial<Record<NavBadgeKey, number>>;

/** Pending counts for sidebar badges. Zero/absent keys are hidden by the shell. */
export async function getNavBadges(user: AuthUser): Promise<NavBadges> {
  const badges: NavBadges = {};

  try {
    if (can(user, "timesheet:approve")) {
      const n = await prisma.timesheet.count({
        where: { status: "submitted" },
      });
      if (n > 0) badges.timesheets = n;
    }
  } catch {
    /* table/status may differ in older DBs */
  }

  try {
    if (can(user, "quality:review")) {
      const n = await prisma.task.count({
        where: { status: "submitted_for_review", deletedAt: null },
      });
      if (n > 0) badges.reviews = n;
    }
  } catch {
    /* ignore */
  }

  try {
    if (can(user, "leave:approve")) {
      const n = await prisma.leaveApplication.count({
        where: { status: "pending" },
      });
      if (n > 0) badges.leave = n;
    }
  } catch {
    /* ignore */
  }

  try {
    const n = await prisma.notification.count({
      where: { userId: user.id, readAt: null },
    });
    if (n > 0) badges.notifications = n;
  } catch {
    /* ignore */
  }

  return badges;
}
