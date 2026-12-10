import "dotenv/config";
import { prisma } from "../lib/prisma";
import { newId } from "../lib/id";

function utcDate(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

function istStamp(ymd: string, hhmm: string): Date {
  return new Date(`${ymd}T${hhmm}:00+05:30`);
}

async function deleteTasksByIds(taskIds: string[]) {
  if (taskIds.length === 0) return;
  const reviews = await prisma.qualityReview.findMany({
    where: { taskId: { in: taskIds } },
    select: { id: true },
  });
  const reviewIds = reviews.map((r) => r.id);
  const reworks = await prisma.reworkRecord.findMany({
    where: { taskId: { in: taskIds } },
    select: { id: true },
  });
  const reworkIds = reworks.map((r) => r.id);

  if (reworkIds.length > 0) {
    await prisma.reworkAttribution.deleteMany({ where: { reworkRecordId: { in: reworkIds } } });
    await prisma.reworkRecord.deleteMany({ where: { id: { in: reworkIds } } });
  }
  if (reviewIds.length > 0) {
    await prisma.qualityReviewScore.deleteMany({ where: { reviewId: { in: reviewIds } } });
    await prisma.qualityReview.deleteMany({ where: { id: { in: reviewIds } } });
  }
  await prisma.evidenceItem.deleteMany({ where: { taskId: { in: taskIds } } });
  await prisma.taskDependency.deleteMany({
    where: { OR: [{ taskId: { in: taskIds } }, { dependsOnTaskId: { in: taskIds } }] },
  });
  await prisma.taskChecklistItem.deleteMany({ where: { taskId: { in: taskIds } } });
  await prisma.subtask.deleteMany({ where: { taskId: { in: taskIds } } });
  await prisma.taskComment.deleteMany({ where: { taskId: { in: taskIds } } });
  await prisma.taskAttachment.deleteMany({ where: { taskId: { in: taskIds } } });
  await prisma.taskActivity.deleteMany({ where: { taskId: { in: taskIds } } });
  await prisma.taskDeadlineRevision.deleteMany({ where: { taskId: { in: taskIds } } });
  await prisma.taskEstimateRevision.deleteMany({ where: { taskId: { in: taskIds } } });
  await prisma.taskRecurrence.deleteMany({ where: { taskId: { in: taskIds } } });
  await prisma.timesheetEntry.updateMany({
    where: { taskId: { in: taskIds } },
    data: { taskId: null },
  });
  await prisma.timerSession.updateMany({
    where: { taskId: { in: taskIds } },
    data: { taskId: null },
  });
  await prisma.taskAssignment.deleteMany({ where: { taskId: { in: taskIds } } });
  await prisma.task.deleteMany({ where: { id: { in: taskIds } } });
}

async function deleteEmployeesByIds(empIds: string[]) {
  if (empIds.length === 0) return;
  const users = await prisma.user.findMany({
    where: { employeeId: { in: empIds } },
    select: { id: true },
  });
  const userIds = users.map((u) => u.id);

  await prisma.reworkAttribution.deleteMany({ where: { employeeId: { in: empIds } } });
  await prisma.reworkRecord.updateMany({
    where: { causeOverriddenById: { in: empIds } },
    data: { causeOverriddenById: null },
  });
  await prisma.taskAssignment.deleteMany({ where: { employeeId: { in: empIds } } });
  await prisma.taskComment.deleteMany({ where: { authorId: { in: empIds } } });
  await prisma.taskActivity.deleteMany({ where: { actorId: { in: empIds } } });
  await prisma.projectMember.deleteMany({ where: { employeeId: { in: empIds } } });
  await prisma.departmentLead.deleteMany({ where: { employeeId: { in: empIds } } });
  await prisma.employeePosition.deleteMany({ where: { employeeId: { in: empIds } } });
  await prisma.employeeSkill.deleteMany({ where: { employeeId: { in: empIds } } });
  await prisma.employeeKRA.deleteMany({ where: { employeeId: { in: empIds } } });
  await prisma.kPITarget.deleteMany({ where: { employeeId: { in: empIds } } });
  await prisma.managerRating.deleteMany({ where: { employeeId: { in: empIds } } });

  const appraisals = await prisma.monthlyAppraisal.findMany({
    where: { employeeId: { in: empIds } },
    select: { id: true },
  });
  const appraisalIds = appraisals.map((a) => a.id);
  if (appraisalIds.length > 0) {
    await prisma.appraisalFeedback.deleteMany({ where: { appraisalId: { in: appraisalIds } } });
    await prisma.appraisalAdjustment.deleteMany({ where: { appraisalId: { in: appraisalIds } } });
    await prisma.monthlyAppraisal.deleteMany({ where: { id: { in: appraisalIds } } });
  }
  const evals = await prisma.kPIEvaluation.findMany({
    where: { employeeId: { in: empIds } },
    select: { id: true },
  });
  const evalIds = evals.map((e) => e.id);
  if (evalIds.length > 0) {
    await prisma.kPIScoreComponent.deleteMany({ where: { evaluationId: { in: evalIds } } });
    await prisma.kPIEvaluation.deleteMany({ where: { id: { in: evalIds } } });
  }

  const pips = await prisma.performanceImprovementPlan.findMany({
    where: { employeeId: { in: empIds } },
    select: { id: true },
  });
  const pipIds = pips.map((p) => p.id);
  if (pipIds.length > 0) {
    await prisma.improvementPlanReview.deleteMany({ where: { planId: { in: pipIds } } });
    await prisma.performanceImprovementPlan.deleteMany({ where: { id: { in: pipIds } } });
  }

  await prisma.attendanceCorrection.deleteMany({
    where: { OR: [{ employeeId: { in: empIds } }, { decidedById: { in: empIds } }] },
  });
  await prisma.attendance.deleteMany({ where: { employeeId: { in: empIds } } });
  await prisma.leaveLedger.deleteMany({
    where: { OR: [{ employeeId: { in: empIds } }, { createdById: { in: empIds } }] },
  });
  await prisma.leaveApplication.deleteMany({
    where: { OR: [{ employeeId: { in: empIds } }, { decidedById: { in: empIds } }] },
  });

  const sheets = await prisma.timesheet.findMany({
    where: { employeeId: { in: empIds } },
    select: { id: true },
  });
  const sheetIds = sheets.map((s) => s.id);
  if (sheetIds.length > 0) {
    await prisma.timesheetApproval.deleteMany({ where: { timesheetId: { in: sheetIds } } });
    await prisma.timesheetEntryRevision.deleteMany({
      where: { entry: { timesheetId: { in: sheetIds } } },
    });
    await prisma.timesheetEntry.deleteMany({ where: { timesheetId: { in: sheetIds } } });
    await prisma.timesheet.deleteMany({ where: { id: { in: sheetIds } } });
  }
  const timers = await prisma.timerSession.findMany({
    where: { employeeId: { in: empIds } },
    select: { id: true },
  });
  const timerIds = timers.map((t) => t.id);
  if (timerIds.length > 0) {
    await prisma.timerSegment.deleteMany({ where: { timerSessionId: { in: timerIds } } });
    await prisma.timerSession.deleteMany({ where: { id: { in: timerIds } } });
  }

  if (userIds.length > 0) {
    await prisma.notificationOutbox.deleteMany({
      where: { notification: { userId: { in: userIds } } },
    });
    await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.notificationPreference.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.loginHistory.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.savedView.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }

  await prisma.employee.deleteMany({ where: { id: { in: empIds } } });
}

async function main() {
  console.log("Trimming database to clean department-wise 4-5 records per flow...");

  const mktDept = await prisma.department.findUniqueOrThrow({ where: { code: "MKT" } });
  const adDept = await prisma.department.findUniqueOrThrow({ where: { code: "AD" } });

  // 1. Keep ONLY a crisp 3-department employee roster (4-5 in WEB, 3 in MKT, 2 in AD)
  // Plus AG-022 inactive Prabha for history if linked, or remove extra demo AG-006..008, AG-010..015 and IDOR-*
  const removeEmps = await prisma.employee.findMany({
    where: {
      OR: [
        { employeeCode: { in: ["AG-006", "AG-007", "AG-008", "AG-010", "AG-011", "AG-012", "AG-013", "AG-014", "AG-015"] } },
        { employeeCode: { startsWith: "IDOR-" } },
      ],
    },
    select: { id: true },
  });
  await deleteEmployeesByIds(removeEmps.map((e) => e.id));

  // Move Vikram (AG-005) cleanly to MKT department so MKT has 3 active members (Priti lead, Vikram, Sahil)
  const vikram = await prisma.employee.findUnique({ where: { employeeCode: "AG-005" } });
  if (vikram && vikram.departmentId !== mktDept.id) {
    const mktExec = await prisma.designation.findFirst({ where: { departmentId: mktDept.id } });
    await prisma.employee.update({
      where: { id: vikram.id },
      data: { departmentId: mktDept.id, designationId: mktExec?.id ?? vikram.designationId },
    });
  }

  // Delete orphan test users (pw.*, blocked.*, created.*, lockout.*, unlinked.*, idor-user-*)
  const junkUsers = await prisma.user.findMany({
    where: {
      OR: [
        { email: { startsWith: "idor-" } },
        { email: { startsWith: "pw." } },
        { email: { startsWith: "blocked." } },
        { email: { startsWith: "created." } },
        { email: { startsWith: "lockout." } },
        { email: { startsWith: "unlinked." } },
        { email: { startsWith: "sa.task." } },
      ],
    },
    select: { id: true },
  });
  const junkUserIds = junkUsers.map((u) => u.id);
  if (junkUserIds.length > 0) {
    await prisma.notificationOutbox.deleteMany({
      where: { notification: { userId: { in: junkUserIds } } },
    });
    await prisma.notification.deleteMany({ where: { userId: { in: junkUserIds } } });
    await prisma.session.deleteMany({ where: { userId: { in: junkUserIds } } });
    await prisma.loginHistory.deleteMany({ where: { userId: { in: junkUserIds } } });
    await prisma.user.deleteMany({ where: { id: { in: junkUserIds } } });
  }

  // 2. Keep clean 4-5 tasks per department (removing test leftovers & redundant tasks)
  const removeTasks = await prisma.task.findMany({
    where: {
      OR: [
        { title: { startsWith: "Integration task" } },
        { title: { startsWith: "Conflict " } },
        { code: { in: ["TSK-FLOW-002", "TSK-FLOW-003", "TSK-FLOW-008", "TSK-FLOW-009", "TSK-PROP-001"] } },
      ],
    },
    select: { id: true },
  });
  await deleteTasksByIds(removeTasks.map((t) => t.id));

  // Ensure TSK-FLOW-006 is in MKT / PRJ-CLIENT / assigned to Vikram so WEB = 5 tasks & MKT = 4 tasks
  const prjClient = await prisma.project.findUniqueOrThrow({ where: { code: "PRJ-CLIENT" } });
  const tsk6 = await prisma.task.findUnique({ where: { code: "TSK-FLOW-006" } });
  if (tsk6 && vikram) {
    await prisma.task.update({
      where: { id: tsk6.id },
      data: { departmentId: mktDept.id, projectId: prjClient.id },
    });
    await prisma.taskAssignment.deleteMany({ where: { taskId: tsk6.id } });
    await prisma.taskAssignment.create({
      data: {
        id: newId(),
        taskId: tsk6.id,
        employeeId: vikram.id,
        allocatedHours: "4.00",
        contributionShare: "1.0000",
      },
    });
  }

  // Add 2 compact tasks in Admin (AD / PRJ-002) for Abcd & Suman so all 3 departments have tasks
  const prjAd = await prisma.project.findUnique({ where: { code: "PRJ-002" } });
  const suman = await prisma.employee.findUnique({ where: { employeeCode: "AG-023" } });
  const abcd = await prisma.employee.findUnique({ where: { employeeCode: "AG-026" } });
  const featCat = await prisma.taskCategory.findFirstOrThrow({ where: { deletedAt: null } });
  const cxM = await prisma.complexityLevel.findUnique({ where: { key: "M" } });
  if (prjAd && suman && abcd) {
    for (const adSpec of [
      {
        code: "TSK-AD-001",
        title: "Verify Q4 Onboarding Records",
        status: "approved",
        deadline: "2026-12-10",
        firstSubmittedAt: istStamp("2026-12-06", "15:00"),
        finalApprovedAt: istStamp("2026-12-07", "11:00"),
      },
      {
        code: "TSK-AD-002",
        title: "Prepare December Facility Audit Checklist",
        status: "in_progress",
        deadline: "2026-12-16",
      },
    ]) {
      const exists = await prisma.task.findUnique({ where: { code: adSpec.code } });
      if (!exists) {
        const t = await prisma.task.create({
          data: {
            id: newId(),
            code: adSpec.code,
            title: adSpec.title,
            description: "Admin department operational task",
            departmentId: adDept.id,
            projectId: prjAd.id,
            categoryId: featCat.id,
            complexityLevelId: cxM?.id,
            status: adSpec.status,
            priority: "medium",
            creatorId: suman.id,
            originalEstimateHours: "4.00",
            currentEstimateHours: "4.00",
            startDate: utcDate("2026-12-04"),
            originalDeadline: utcDate(adSpec.deadline),
            currentDeadline: utcDate(adSpec.deadline),
            firstSubmittedAt: adSpec.firstSubmittedAt ?? null,
            finalApprovedAt: adSpec.finalApprovedAt ?? null,
          },
        });
        await prisma.taskAssignment.create({
          data: {
            id: newId(),
            taskId: t.id,
            employeeId: abcd.id,
            allocatedHours: "4.00",
            contributionShare: "1.0000",
          },
        });
      }
    }
  }

  // 3. Compact Leave Applications to 5 crisp records covering ALL 4 types (casual, sick, earned, unpaid)
  const keepLeaveReasons = [
    "[flow-casual-approved-rohan]",
    "[flow-sick-approved-neha]",
    "[flow-earned-approved-vikram]",
    "[flow-unpaid-pending-rohan]",
    "[flow-casual-pending-abcd]",
  ];
  const allLeaves = await prisma.leaveApplication.findMany();
  const dropLeaveIds = allLeaves
    .filter((l) => !keepLeaveReasons.some((tag) => (l.reason ?? "").includes(tag)))
    .map((l) => l.id);
  if (dropLeaveIds.length > 0) {
    await prisma.leaveLedger.deleteMany({ where: { leaveApplicationId: { in: dropLeaveIds } } });
    await prisma.leaveApplication.deleteMany({ where: { id: { in: dropLeaveIds } } });
  }

  // 4. Compact Attendance to ONLY 5 recent days (Dec 3, 4, 5, 7, 8)
  const keepDates = new Set(["2026-12-03", "2026-12-04", "2026-12-05", "2026-12-07", "2026-12-08"]);
  const allAtt = await prisma.attendance.findMany({ select: { id: true, workDate: true } });
  const dropAttIds = allAtt
    .filter((a) => !keepDates.has(a.workDate.toISOString().slice(0, 10)))
    .map((a) => a.id);
  if (dropAttIds.length > 0) {
    await prisma.attendanceCorrection.deleteMany({ where: { attendanceId: { in: dropAttIds } } });
    await prisma.attendance.deleteMany({ where: { id: { in: dropAttIds } } });
  }

  // 5. Compact Timesheets to 5 recent Dec records (remove old Nov sheets cleanly)
  const novSheets = await prisma.timesheet.findMany({
    where: { weekStart: { lt: utcDate("2026-11-30") } },
    select: { id: true },
  });
  const novSheetIds = novSheets.map((s) => s.id);
  if (novSheetIds.length > 0) {
    await prisma.timesheetApproval.deleteMany({ where: { timesheetId: { in: novSheetIds } } });
    await prisma.timesheetEntryRevision.deleteMany({
      where: { entry: { timesheetId: { in: novSheetIds } } },
    });
    await prisma.timesheetEntry.deleteMany({ where: { timesheetId: { in: novSheetIds } } });
    await prisma.timesheet.deleteMany({ where: { id: { in: novSheetIds } } });
  }

  // 6. Compact Monthly Appraisals to 5 current-period (2026-12) records across roles/depts
  const removeAppraisals = await prisma.monthlyAppraisal.findMany({
    where: { periodMonth: { not: "2026-12" } },
    select: { id: true },
  });
  const removeAppIds = removeAppraisals.map((a) => a.id);
  if (removeAppIds.length > 0) {
    await prisma.appraisalFeedback.deleteMany({ where: { appraisalId: { in: removeAppIds } } });
    await prisma.appraisalAdjustment.deleteMany({ where: { appraisalId: { in: removeAppIds } } });
    await prisma.monthlyAppraisal.deleteMany({ where: { id: { in: removeAppIds } } });
  }
  const removeEvals = await prisma.kPIEvaluation.findMany({
    where: { periodMonth: { not: "2026-12" } },
    select: { id: true },
  });
  const removeEvalIds = removeEvals.map((e) => e.id);
  if (removeEvalIds.length > 0) {
    await prisma.kPIScoreComponent.deleteMany({ where: { evaluationId: { in: removeEvalIds } } });
    await prisma.kPIEvaluation.deleteMany({ where: { id: { in: removeEvalIds } } });
  }

  // Also ensure active notifications stay tidy (keep ONLY 5 crisp seed notifications)
  const keepNotifs = await prisma.notificationOutbox.findMany({
    where: { dedupeKey: { startsWith: "seed:flow:" } },
    select: { notificationId: true },
  });
  const keepNotifIds = [...new Set(keepNotifs.map((n) => n.notificationId))].slice(0, 5);
  await prisma.notificationOutbox.deleteMany({
    where: { notificationId: { notIn: keepNotifIds } },
  });
  await prisma.notification.deleteMany({
    where: { id: { notIn: keepNotifIds } },
  });

  // Ensure timesheets count stays <= 5 (keep current Dec sheets only)
  const allSheets = await prisma.timesheet.findMany({
    orderBy: [{ weekStart: "desc" }, { createdAt: "desc" }],
    select: { id: true },
  });
  if (allSheets.length > 5) {
    const dropSheetIds = allSheets.slice(5).map((s) => s.id);
    await prisma.timesheetApproval.deleteMany({ where: { timesheetId: { in: dropSheetIds } } });
    await prisma.timesheetEntryRevision.deleteMany({
      where: { entry: { timesheetId: { in: dropSheetIds } } },
    });
    await prisma.timesheetEntry.deleteMany({ where: { timesheetId: { in: dropSheetIds } } });
    await prisma.timesheet.deleteMany({ where: { id: { in: dropSheetIds } } });
  }

  const admin = await prisma.user.findUnique({ where: { email: "admin@aarambhgrow.local" } });
  if (admin) {
    await prisma.user.update({
      where: { id: admin.id },
      data: { mustChangePassword: false, failedLoginCount: 0, lockedUntil: null },
    });
  }

  console.log("Compact trim complete.");
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
