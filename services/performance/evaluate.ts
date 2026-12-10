import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";
import { withAudit } from "@/lib/audit";
import { can, type AuthUser } from "@/lib/permissions/can";
import { AppError, forbidden, notFound } from "@/lib/errors";
import { COMPANY_TZ } from "@/lib/time/segments";
import { weekdayOfWorkDate } from "@/lib/attendance/status";
import { getPolicyForDate, toPolicySnapshot } from "@/services/attendance/policy";
import {
  calcTargetAchievement,
  calcWorkQuality,
  calcDeadlineAdherence,
  calcTimesheetCompliance,
  calcEstimationAccuracy,
  calcEmployeeRework,
  calcManagerRating,
  finalizeLeaves,
  proRatedTarget,
  type CreditedTaskInput,
} from "@/lib/kpi/metrics";
import type { Prisma } from "@/generated/prisma/client";

const FORMULA_VERSION = "v1";

function monthBounds(periodMonth: string): { from: Date; to: Date; lastDay: Date } {
  const [y, m] = periodMonth.split("-").map(Number);
  const from = new Date(Date.UTC(y!, m! - 1, 1));
  const to = new Date(Date.UTC(y!, m!, 0));
  return { from, to, lastDay: to };
}

export async function resolveWeightSet(
  departmentId: string | null,
  designationId: string | null,
  asOf: Date,
) {
  const sets = await prisma.kPIWeightSet.findMany({
    where: {
      effectiveFrom: { lte: asOf },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: asOf } }],
    },
    include: { items: { include: { kpiDefinition: true } } },
    orderBy: { version: "desc" },
  });
  const byDes = sets.find(
    (s) => s.designationId && designationId && s.designationId === designationId,
  );
  if (byDes) return byDes;
  const byDept = sets.find(
    (s) => s.departmentId && departmentId && s.departmentId === departmentId && !s.designationId,
  );
  if (byDept) return byDept;
  const global = sets.find((s) => !s.departmentId && !s.designationId);
  if (!global) throw new AppError("NO_WEIGHT_SET", "No KPI weight set configured", 500);
  return global;
}

async function countWorkingAndAvailableDays(input: {
  from: Date;
  to: Date;
  joiningDate: Date;
  exitDate: Date | null;
  employeeId: string;
}): Promise<{ workingDays: number; availableDays: number }> {
  const policy = await getPolicyForDate(input.from);
  const weekdays = policy ? toPolicySnapshot(policy).weekdays : [1, 2, 3, 4, 5, 6];
  const holidays = await prisma.holiday.findMany({
    where: { holidayDate: { gte: input.from, lte: input.to } },
  });
  const holidaySet = new Set(holidays.map((h) => h.holidayDate.toISOString().slice(0, 10)));
  const specials = await prisma.specialWorkingDay.findMany({
    where: { workDate: { gte: input.from, lte: input.to } },
  });
  const specialSet = new Set(specials.map((s) => s.workDate.toISOString().slice(0, 10)));

  let workingDays = 0;
  const workingYmds: string[] = [];
  let cursor = new Date(input.from);
  while (cursor.getTime() <= input.to.getTime()) {
    const ymd = cursor.toISOString().slice(0, 10);
    const wd = weekdayOfWorkDate(cursor);
    const isHoliday = holidaySet.has(ymd);
    const isSpecial = specialSet.has(ymd);
    const isWorking = (!isHoliday && weekdays.includes(wd)) || isSpecial;
    if (isWorking) {
      workingDays += 1;
      workingYmds.push(ymd);
    }
    cursor = new Date(
      Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate() + 1),
    );
  }

  const joinYmd = input.joiningDate.toISOString().slice(0, 10);
  const exitYmd = input.exitDate?.toISOString().slice(0, 10);
  const inEmployment = workingYmds.filter((ymd) => {
    if (ymd < joinYmd) return false;
    if (exitYmd && ymd > exitYmd) return false;
    return true;
  });

  const leaves = await prisma.leaveApplication.findMany({
    where: {
      employeeId: input.employeeId,
      status: "approved",
      startDate: { lte: input.to },
      endDate: { gte: input.from },
    },
  });

  let leaveDays = 0;
  for (const ymd of inEmployment) {
    for (const leave of leaves) {
      const s = leave.startDate.toISOString().slice(0, 10);
      const e = leave.endDate.toISOString().slice(0, 10);
      if (ymd < s || ymd > e) continue;
      if ((ymd === s && leave.startHalfDay) || (ymd === e && leave.endHalfDay)) {
        leaveDays += 0.5;
      } else {
        leaveDays += 1;
      }
      break;
    }
  }

  return {
    workingDays,
    availableDays: Math.max(0, inEmployment.length - leaveDays),
  };
}

async function gatherCreditedTasks(
  employeeId: string,
  from: Date,
  to: Date,
): Promise<{
  tasks: CreditedTaskInput[];
  rework: {
    tasksReviewed: number;
    empCausedCycles: number;
    empCausedHours: number;
    shareAdjEstOfReviewed: number;
  };
}> {
  const assignments = await prisma.taskAssignment.findMany({
    where: { employeeId, unassignedAt: null },
    include: {
      task: {
        include: {
          complexityLevel: true,
          qualityReviews: {
            include: {
              scores: true,
              rework: { include: { attributions: true } },
            },
            orderBy: { cycleNo: "desc" },
          },
          deadlineRevisions: true,
          estimateRevisions: true,
        },
      },
    },
  });

  const tasks: CreditedTaskInput[] = [];
  const reviewedIds = new Set<string>();
  let shareAdjEstOfReviewed = 0;
  let empCausedCycles = 0;
  let empCausedHours = 0;

  for (const a of assignments) {
    const task = a.task;
    const share = Number(a.contributionShare);
    const cx = Number(task.complexityLevel?.multiplier ?? 1);
    const est = Number(task.originalEstimateHours ?? task.currentEstimateHours ?? 0);
    if (est <= 0) continue;

    const approvedAt = task.finalApprovedAt;
    const credited =
      task.status === "approved" &&
      !!approvedAt &&
      approvedAt.getTime() >= from.getTime() &&
      approvedAt.getTime() <= to.getTime() + 86_399_999;

    let effectiveDeadline = task.originalDeadline ?? task.currentDeadline;
    for (const rev of task.deadlineRevisions) {
      if (rev.status !== "approved") continue;
      if (rev.employeeCaused) continue;
      effectiveDeadline = rev.newValue;
    }

    const firstSubmissionAt = task.firstSubmittedAt;
    const onTime =
      !!firstSubmissionAt &&
      !!effectiveDeadline &&
      firstSubmissionAt.getTime() <= effectiveDeadline.getTime();

    const finalReview =
      task.qualityReviews.find((r) => r.decision === "approved") ?? task.qualityReviews[0];
    const qualityScore = finalReview ? Number(finalReview.overallScore) : null;

    const entries = await prisma.timesheetEntry.findMany({
      where: { employeeId, taskId: task.id },
    });
    let logged = entries.reduce((s, e) => s + Number(e.durationHours), 0);

    // Subtract non-employee-caused rework hours from counted actual
    for (const rev of task.qualityReviews) {
      const rr = rev.rework;
      if (!rr || rr.employeeCaused) continue;
      const attributed =
        rr.attributions.length === 0 ||
        rr.attributions.some((at) => at.employeeId === employeeId);
      if (!attributed) continue;
      logged -= Number(rr.reworkHours ?? 0);
    }
    logged = Math.max(0, logged);

    let effectiveEstimate = est * share;
    for (const er of task.estimateRevisions) {
      if (er.status !== "approved") continue;
      if (er.employeeCaused) continue;
      const delta = Number(er.newValue) - Number(er.previousValue);
      effectiveEstimate += delta * share;
    }

    const row: CreditedTaskInput = {
      taskId: task.id,
      originalEstHours: est,
      complexityMultiplier: cx,
      share,
      qualityScore,
      onTime,
      countedActualHours: logged,
      effectiveEstimate,
    };
    if (credited) tasks.push(row);

    for (const rev of task.qualityReviews) {
      if (rev.reviewedAt.getTime() < from.getTime() || rev.reviewedAt.getTime() > to.getTime()) {
        continue;
      }
      if (!reviewedIds.has(task.id)) {
        reviewedIds.add(task.id);
        shareAdjEstOfReviewed += est * share;
      }
      const rr = rev.rework;
      if (!rr || !rr.employeeCaused) continue;
      const attributed =
        rr.attributions.length === 0 ||
        rr.attributions.some((at) => at.employeeId === employeeId);
      if (!attributed) continue;
      empCausedCycles += 1;
      empCausedHours += Number(rr.reworkHours ?? 0);
    }
  }

  return {
    tasks,
    rework: {
      tasksReviewed: reviewedIds.size,
      empCausedCycles,
      empCausedHours,
      shareAdjEstOfReviewed,
    },
  };
}

async function countSubmittedTimesheetDays(
  employeeId: string,
  from: Date,
  to: Date,
): Promise<number> {
  const entries = await prisma.timesheetEntry.findMany({
    where: { employeeId, workDate: { gte: from, lte: to } },
    select: { workDate: true, timesheetId: true },
  });
  const timesheetIds = [...new Set(entries.map((e) => e.timesheetId))];
  const sheets = await prisma.timesheet.findMany({
    where: { id: { in: timesheetIds }, status: { in: ["submitted", "approved"] } },
    select: { id: true },
  });
  const ok = new Set(sheets.map((s) => s.id));
  return new Set(
    entries.filter((e) => ok.has(e.timesheetId)).map((e) => e.workDate.toISOString().slice(0, 10)),
  ).size;
}

export async function calculateEvaluation(
  user: AuthUser,
  input: { employeeId: string; periodMonth: string },
) {
  if (!can(user, "appraisal:calculate") && !can(user, "kpi:read_live")) {
    throw forbidden();
  }
  const emp = await prisma.employee.findUnique({ where: { id: input.employeeId } });
  if (!emp) throw notFound();

  const { from, to, lastDay } = monthBounds(input.periodMonth);
  const weightSet = await resolveWeightSet(emp.departmentId, emp.designationId, lastDay);
  const weightByKey = new Map(
    weightSet.items.map((i) => [i.kpiDefinition.key, Number(i.weight)]),
  );

  const { workingDays, availableDays } = await countWorkingAndAvailableDays({
    from,
    to,
    joiningDate: emp.joiningDate,
    exitDate: emp.exitDate,
    employeeId: emp.id,
  });

  const targetDef = await prisma.kPIDefinition.findUnique({ where: { key: "task_target" } });
  const target = targetDef
    ? await prisma.kPITarget.findFirst({
        where: {
          employeeId: emp.id,
          kpiDefinitionId: targetDef.id,
          periodMonth: input.periodMonth,
          status: { in: ["approved", "locked"] },
        },
        orderBy: { revisionNo: "desc" },
      })
    : null;

  if (target?.status === "approved") {
    await prisma.kPITarget.update({ where: { id: target.id }, data: { status: "locked" } });
  }

  const baseTarget = target ? Number(target.baseValue) : 0;
  const pr = target ? proRatedTarget(baseTarget, availableDays, workingDays) : 0;
  const gathered = await gatherCreditedTasks(emp.id, from, to);
  const submittedDays = await countSubmittedTimesheetDays(emp.id, from, to);
  const rating = await prisma.managerRating.findUnique({
    where: {
      employeeId_periodMonth: { employeeId: emp.id, periodMonth: input.periodMonth },
    },
  });

  const leaves = [
    calcTargetAchievement({
      tasks: gathered.tasks,
      proRatedTarget: pr,
      weight: weightByKey.get("task_target") ?? 25,
    }),
    calcWorkQuality({
      tasks: gathered.tasks,
      weight: weightByKey.get("work_quality") ?? 25,
    }),
    calcDeadlineAdherence({
      tasks: gathered.tasks,
      weight: weightByKey.get("deadline") ?? 20,
    }),
    calcTimesheetCompliance({
      availableDays,
      submittedDays,
      weight: weightByKey.get("timesheet_compliance") ?? 7.5,
    }),
    calcEstimationAccuracy({
      tasks: gathered.tasks,
      weight: weightByKey.get("estimation_accuracy") ?? 7.5,
    }),
    calcEmployeeRework({
      rework: gathered.rework,
      weight: weightByKey.get("rework") ?? 10,
    }),
    calcManagerRating({
      rating: rating?.rating ?? null,
      weight: weightByKey.get("communication") ?? 5,
    }),
  ];

  const result = finalizeLeaves(leaves);
  const defs = await prisma.kPIDefinition.findMany();
  const defByKey = new Map(defs.map((d) => [d.key, d]));

  const latest = await prisma.kPIEvaluation.findFirst({
    where: { employeeId: emp.id, periodMonth: input.periodMonth },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const evalId = newId();

  const inputsJson = {
    periodMonth: input.periodMonth,
    workingDays,
    availableDays,
    baseTarget,
    proRatedTarget: pr,
    submittedDays,
    creditedTaskIds: gathered.tasks.map((t) => t.taskId),
    weightSetId: weightSet.id,
    rating: rating?.rating ?? null,
    tz: COMPANY_TZ,
  };

  await withAudit(
    {
      actorUserId: user.id,
      action: "kpi.evaluate",
      entityType: "KPIEvaluation",
      entityId: evalId,
      after: { version, finalScore: result.finalScore, grade: result.grade },
    },
    async (tx) => {
      const existingApp = await tx.monthlyAppraisal.findUnique({
        where: {
          employeeId_periodMonth: {
            employeeId: emp.id,
            periodMonth: input.periodMonth,
          },
        },
      });
      if (existingApp && ["published", "acknowledged"].includes(existingApp.status)) {
        throw new AppError("FROZEN", "Published appraisal cannot be recalculated", 409);
      }

      await tx.kPIEvaluation.create({
        data: {
          id: evalId,
          employeeId: emp.id,
          periodMonth: input.periodMonth,
          version,
          formulaVersion: FORMULA_VERSION,
          weightSetId: weightSet.id,
          finalScore: result.finalScore,
          grade: result.grade,
          coveragePct: result.coveragePct,
          needsManualReview: result.needsManualReview,
          inputs: inputsJson as Prisma.InputJsonValue,
        },
      });
      for (const leaf of result.leaves) {
        const def = defByKey.get(leaf.key);
        if (!def) continue;
        await tx.kPIScoreComponent.create({
          data: {
            id: newId(),
            evaluationId: evalId,
            kpiDefinitionId: def.id,
            state: leaf.state,
            rawValue: leaf.raw,
            normalisedScore: leaf.normalised,
            weight: leaf.weight,
            contribution: leaf.contribution,
            sources: (leaf.sources as Prisma.InputJsonValue) ?? undefined,
            formulaText: leaf.formulaText,
          },
        });
      }

      if (existingApp) {
        await tx.monthlyAppraisal.update({
          where: { id: existingApp.id },
          data: {
            status: "calculated",
            evaluationId: evalId,
            finalScore: result.finalScore,
            grade: result.grade,
            coveragePct: result.coveragePct,
          },
        });
      } else {
        await tx.monthlyAppraisal.create({
          data: {
            id: newId(),
            employeeId: emp.id,
            periodMonth: input.periodMonth,
            status: "calculated",
            evaluationId: evalId,
            finalScore: result.finalScore,
            grade: result.grade,
            coveragePct: result.coveragePct,
          },
        });
      }
    },
  );

  return prisma.kPIEvaluation.findUniqueOrThrow({
    where: { id: evalId },
    include: { components: { include: { kpiDefinition: true } } },
  });
}

export async function getEvaluation(user: AuthUser, evaluationId: string) {
  const evaluation = await prisma.kPIEvaluation.findUnique({
    where: { id: evaluationId },
    include: {
      components: { include: { kpiDefinition: true } },
      employee: true,
      appraisals: true,
    },
  });
  if (!evaluation) throw notFound();

  const published = evaluation.appraisals.some((a) =>
    ["published", "acknowledged"].includes(a.status),
  );
  const isOwner = evaluation.employeeId === user.employeeId;
  if (
    published &&
    (can(user, "appraisal:read_published", {
      isSelf: isOwner,
      ownerEmployeeId: evaluation.employeeId,
    }) ||
      can(user, "kpi:read_live"))
  ) {
    return evaluation;
  }
  if (can(user, "kpi:read_live") || can(user, "appraisal:calculate")) {
    return evaluation;
  }
  throw forbidden();
}
