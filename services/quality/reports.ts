import { prisma } from "@/lib/prisma";
import { can, type AuthUser } from "@/lib/permissions/can";
import { forbidden } from "@/lib/errors";

export async function getQualityReport(
  user: AuthUser,
  filters: { from: Date; to: Date; departmentId?: string },
) {
  if (!can(user, "metrics:operational") && !can(user, "quality:review")) {
    throw forbidden();
  }

  const deptFilter =
    user.roleKey === "team_leader"
      ? { departmentId: { in: user.ledDepartmentIds } }
      : filters.departmentId
        ? { departmentId: filters.departmentId }
        : {};

  const reviews = await prisma.qualityReview.findMany({
    where: {
      reviewedAt: { gte: filters.from, lte: filters.to },
      task: { ...deptFilter, deletedAt: null },
    },
    include: {
      task: { select: { departmentId: true, department: true } },
      rework: true,
    },
  });

  const firstPass = reviews.filter((r) => r.isFirstPass);
  const firstPassApproved = firstPass.filter((r) => r.decision === "approved").length;
  const firstPassYield =
    firstPass.length === 0 ? null : firstPassApproved / firstPass.length;

  const avgScore =
    reviews.length === 0
      ? 0
      : reviews.reduce((s, r) => s + Number(r.overallScore), 0) / reviews.length;

  const byDept = new Map<string, { name: string; count: number; scoreSum: number }>();
  for (const r of reviews) {
    const id = r.task.departmentId;
    const row = byDept.get(id) ?? {
      name: r.task.department.name,
      count: 0,
      scoreSum: 0,
    };
    row.count += 1;
    row.scoreSum += Number(r.overallScore);
    byDept.set(id, row);
  }

  const reworks = reviews.map((r) => r.rework).filter(Boolean);
  const byReason = new Map<string, number>();
  let employeeCaused = 0;
  let notEmployeeCaused = 0;
  let overrides = 0;
  for (const rw of reworks) {
    if (!rw) continue;
    const code = rw.reasonCode || "other";
    byReason.set(code, (byReason.get(code) ?? 0) + 1);
    if (rw.employeeCaused) employeeCaused += 1;
    else notEmployeeCaused += 1;
    if (rw.causeOverriddenById) overrides += 1;
  }

  return {
    reviewCount: reviews.length,
    firstPassCount: firstPass.length,
    firstPassYield,
    avgScore,
    byDepartment: [...byDept.entries()].map(([id, v]) => ({
      departmentId: id,
      name: v.name,
      count: v.count,
      avgScore: v.scoreSum / v.count,
    })),
    reworkByReason: [...byReason.entries()].map(([code, count]) => ({ code, count })),
    employeeCaused,
    notEmployeeCaused,
    overrides,
  };
}
