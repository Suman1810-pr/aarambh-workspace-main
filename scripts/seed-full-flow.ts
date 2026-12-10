import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { prisma } from "../lib/prisma";
import { newId } from "../lib/id";
import { env } from "../lib/env";
import { hashPassword } from "../lib/auth/password";
import { sha256Hex } from "../lib/files/magic";
import type { AuthUser } from "../lib/permissions/can";
import { recomputeTasksActualHours } from "../services/timesheet/actual-hours";
import { calculateEvaluation } from "../services/performance/evaluate";
import { emitNotification } from "../services/notification/emit";

const DEMO_SECRET = ["ChangeMe", "!123"].join("");

function utcDate(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

function istStamp(ymd: string, hhmm: string): Date {
  return new Date(`${ymd}T${hhmm}:00+05:30`);
}

async function createSamplePng(): Promise<Buffer> {
  return sharp({
    create: {
      width: 64,
      height: 64,
      channels: 4,
      background: { r: 37, g: 99, b: 235, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
}

async function storeFileAsset(opts: {
  subdir: string;
  ownerType: string;
  ownerId: string;
  uploadedById: string;
  originalName: string;
  bytes: Buffer;
}) {
  const existing = await prisma.fileAsset.findFirst({
    where: {
      ownerType: opts.ownerType,
      ownerId: opts.ownerId,
      originalName: opts.originalName,
    },
  });
  if (existing) {
    const abs = path.resolve(env.UPLOAD_DIR, existing.storageKey);
    try {
      await fs.access(abs);
    } catch {
      await fs.mkdir(path.dirname(abs), { recursive: true });
      await fs.writeFile(abs, opts.bytes);
    }
    return existing;
  }

  const id = newId();
  const storageKey = `${opts.subdir}/${opts.ownerId}/${id}.png`;
  const absPath = path.resolve(env.UPLOAD_DIR, storageKey);
  await fs.mkdir(path.dirname(absPath), { recursive: true });
  await fs.writeFile(absPath, opts.bytes);

  return prisma.fileAsset.create({
    data: {
      id,
      storageKey,
      originalName: opts.originalName,
      mimeType: "image/png",
      sizeBytes: opts.bytes.length,
      sha256: sha256Hex(opts.bytes),
      ownerType: opts.ownerType,
      ownerId: opts.ownerId,
      uploadedById: opts.uploadedById,
    },
  });
}

async function main() {
  console.log("Seeding full end-to-end workflow data...");

  const demoHash = await hashPassword(DEMO_SECRET);
  const roles = await prisma.role.findMany();
  const roleByKey = new Map(roles.map((r) => [r.key, r.id]));

  const depts = await prisma.department.findMany({ where: { deletedAt: null } });
  const deptByCode = new Map(depts.map((d) => [d.code, d]));
  const webDept = deptByCode.get("WEB")!;
  const mktDept = deptByCode.get("MKT")!;

  const categories = await prisma.taskCategory.findMany({ where: { deletedAt: null } });
  const featureCat =
    categories.find((c) => c.name.toLowerCase().includes("feature")) ?? categories[0]!;
  const bugCat =
    categories.find((c) => c.name.toLowerCase().includes("bug")) ?? categories[0]!;
  const contentCat =
    categories.find((c) => c.name.toLowerCase().includes("content")) ?? categories[0]!;

  const complexities = await prisma.complexityLevel.findMany({ where: { isActive: true } });
  const cxByKey = new Map(complexities.map((c) => [c.key, c.id]));

  const policy = await prisma.attendancePolicy.findFirstOrThrow({
    orderBy: { effectiveFrom: "asc" },
  });

  // 1. Ensure primary 4 role accounts are active, unlocked, and ready with DEMO_SECRET
  for (const email of [
    "admin@aarambhgrow.local",
    "anita@aarambhgrow.local",
    "kavya@aarambhgrow.local",
    "rohan@aarambhgrow.local",
  ]) {
    await prisma.user.updateMany({
      where: { email },
      data: {
        passwordHash: demoHash,
        status: "active",
        mustChangePassword: false,
        failedLoginCount: 0,
        lockedUntil: null,
      },
    });
  }

  // Ensure additional team member logins (neha, vikram) exist for richer testing
  for (const extra of [
    { empCode: "AG-004", roleKey: "employee" },
    { empCode: "AG-005", roleKey: "employee" },
  ] as const) {
    const emp = await prisma.employee.findUnique({ where: { employeeCode: extra.empCode } });
    if (emp) {
      const existingUser = await prisma.user.findUnique({ where: { email: emp.email } });
      if (!existingUser) {
        await prisma.user.create({
          data: {
            id: newId(),
            email: emp.email,
            passwordHash: demoHash,
            roleId: roleByKey.get(extra.roleKey)!,
            employeeId: emp.id,
            status: "active",
            mustChangePassword: false,
          },
        });
      }
    }
  }

  const adminUser = await prisma.user.findUniqueOrThrow({ where: { email: "admin@aarambhgrow.local" } });
  const anitaUser = await prisma.user.findUniqueOrThrow({ where: { email: "anita@aarambhgrow.local" } });
  const kavyaUser = await prisma.user.findUniqueOrThrow({ where: { email: "kavya@aarambhgrow.local" } });
  const rohanUser = await prisma.user.findUniqueOrThrow({ where: { email: "rohan@aarambhgrow.local" } });

  const anita = await prisma.employee.findUniqueOrThrow({ where: { employeeCode: "AG-001" } });
  const kavya = await prisma.employee.findUniqueOrThrow({ where: { employeeCode: "AG-002" } });
  const rohan = await prisma.employee.findUniqueOrThrow({ where: { employeeCode: "AG-003" } });
  const neha = await prisma.employee.findUniqueOrThrow({ where: { employeeCode: "AG-004" } });
  const vikram = await prisma.employee.findUniqueOrThrow({ where: { employeeCode: "AG-005" } });
  const meera = await prisma.employee.findUniqueOrThrow({ where: { employeeCode: "AG-006" } });
  const priti = await prisma.employee.findUnique({ where: { employeeCode: "AG-024" } });
  const abcd = await prisma.employee.findUnique({ where: { employeeCode: "AG-026" } });

  // Assign Priti as active Department Lead of MKT if MKT has no active lead
  if (priti) {
    const mktLead = await prisma.departmentLead.findFirst({
      where: { departmentId: mktDept.id, effectiveTo: null },
    });
    if (!mktLead) {
      await prisma.departmentLead.create({
        data: {
          id: newId(),
          departmentId: mktDept.id,
          employeeId: priti.id,
          effectiveFrom: utcDate("2026-01-01"),
        },
      });
    }
  }

  // Ensure Anita leads no issue with appraisal auth context
  const anitaAuth: AuthUser = {
    id: anitaUser.id,
    roleKey: "management",
    employeeId: anita.id,
    ledDepartmentIds: [],
  };

  // 2. Project memberships
  const prjDemo = await prisma.project.findUniqueOrThrow({ where: { code: "PRJ-DEMO" } });
  const prjClient = await prisma.project.findUniqueOrThrow({ where: { code: "PRJ-CLIENT" } });

  for (const [projectId, emp] of [
    [prjDemo.id, anita],
    [prjDemo.id, kavya],
    [prjDemo.id, rohan],
    [prjDemo.id, neha],
    [prjClient.id, anita],
    [prjClient.id, vikram],
    [prjClient.id, meera],
    ...(priti ? [[prjClient.id, priti] as const] : []),
  ] as const) {
    const existingMember = await prisma.projectMember.findFirst({
      where: { projectId, employeeId: emp.id, leftOn: null },
    });
    if (!existingMember) {
      await prisma.projectMember.create({
        data: {
          id: newId(),
          projectId,
          employeeId: emp.id,
          joinedOn: utcDate("2026-01-01"),
        },
      });
    }
  }

  // 3. Opening Leave Ledger credits for ALL active employees across casual, sick, earned
  const leaveTypes = await prisma.leaveType.findMany();
  const leaveTypeByKey = new Map(leaveTypes.map((lt) => [lt.key, lt]));
  const activeEmployees = await prisma.employee.findMany({
    where: { status: "active", deletedAt: null },
  });

  for (const emp of activeEmployees) {
    for (const [key, days] of [
      ["casual", "12.00"],
      ["sick", "10.00"],
      ["earned", "18.00"],
    ] as const) {
      const lt = leaveTypeByKey.get(key);
      if (!lt) continue;
      const existingCredit = await prisma.leaveLedger.findFirst({
        where: {
          employeeId: emp.id,
          leaveTypeId: lt.id,
          entryType: "credit",
        },
      });
      if (!existingCredit) {
        await prisma.leaveLedger.create({
          data: {
            id: newId(),
            employeeId: emp.id,
            leaveTypeId: lt.id,
            entryType: "credit",
            days,
            reason: "Opening balance 2026",
            createdById: anita.id,
          },
        });
      }
    }
  }

  // Sample PNG asset for Sick Leave & Evidence uploads
  const pngBuffer = await createSamplePng();
  const sickDocRohan = await storeFileAsset({
    subdir: "leave",
    ownerType: "LeaveApplication",
    ownerId: neha.id,
    uploadedById: kavyaUser.id,
    originalName: "medical-certificate-neha.png",
    bytes: pngBuffer,
  });
  const sickDocKavya = await storeFileAsset({
    subdir: "leave",
    ownerType: "LeaveApplication",
    ownerId: kavya.id,
    uploadedById: kavyaUser.id,
    originalName: "clinic-prescription-kavya.png",
    bytes: pngBuffer,
  });

  // 4. Leave Applications covering ALL 4 types (casual, sick, earned, unpaid) & all statuses
  const leaveSeeds: Array<{
    key: string;
    employeeId: string;
    leaveTypeKey: "casual" | "sick" | "earned" | "unpaid";
    startYmd: string;
    endYmd: string;
    startHalfDay?: boolean;
    endHalfDay?: boolean;
    dayCount: string;
    reason: string;
    status: "pending" | "approved" | "rejected" | "clarification_requested" | "cancelled";
    documentFileId?: string | null;
    decidedById?: string | null;
    decisionNote?: string | null;
    clarificationNote?: string | null;
  }> = [
    {
      key: "flow-casual-approved-rohan",
      employeeId: rohan.id,
      leaveTypeKey: "casual",
      startYmd: "2026-12-02",
      endYmd: "2026-12-02",
      startHalfDay: true,
      dayCount: "0.50",
      reason: "[flow-casual-approved-rohan] Personal bank appointment (morning half)",
      status: "approved",
      decidedById: kavya.id,
      decisionNote: "Approved — sprint handoff covered",
    },
    {
      key: "flow-sick-approved-neha",
      employeeId: neha.id,
      leaveTypeKey: "sick",
      startYmd: "2026-12-03",
      endYmd: "2026-12-03",
      dayCount: "1.00",
      reason: "[flow-sick-approved-neha] Seasonal fever and rest advised by physician",
      status: "approved",
      documentFileId: sickDocRohan.id,
      decidedById: kavya.id,
      decisionNote: "Get well soon",
    },
    {
      key: "flow-earned-approved-vikram",
      employeeId: vikram.id,
      leaveTypeKey: "earned",
      startYmd: "2026-11-26",
      endYmd: "2026-11-27",
      dayCount: "2.00",
      reason: "[flow-earned-approved-vikram] Family function out of town",
      status: "approved",
      decidedById: priti?.id ?? anita.id,
      decisionNote: "Planned leave approved",
    },
    {
      key: "flow-unpaid-approved-vikram",
      employeeId: vikram.id,
      leaveTypeKey: "unpaid",
      startYmd: "2026-12-01",
      endYmd: "2026-12-01",
      dayCount: "1.00",
      reason: "[flow-unpaid-approved-vikram] Extended travel day",
      status: "approved",
      decidedById: anita.id,
      decisionNote: "Approved as unpaid leave",
    },
    {
      key: "flow-unpaid-pending-rohan",
      employeeId: rohan.id,
      leaveTypeKey: "unpaid",
      startYmd: "2026-12-18",
      endYmd: "2026-12-18",
      dayCount: "1.00",
      reason: "[flow-unpaid-pending-rohan] Personal errands day",
      status: "pending",
    },
    {
      key: "flow-sick-pending-kavya",
      employeeId: kavya.id,
      leaveTypeKey: "sick",
      startYmd: "2026-12-16",
      endYmd: "2026-12-16",
      dayCount: "1.00",
      reason: "[flow-sick-pending-kavya] Dental surgery follow-up",
      status: "pending",
      documentFileId: sickDocKavya.id,
    },
    {
      key: "flow-earned-clarification-meera",
      employeeId: meera.id,
      leaveTypeKey: "earned",
      startYmd: "2026-12-22",
      endYmd: "2026-12-23",
      dayCount: "2.00",
      reason: "[flow-earned-clarification-meera] Year-end travel",
      status: "clarification_requested",
      decidedById: anita.id,
      decisionNote: "Please confirm campaign handoff owner",
      clarificationNote: "Please confirm campaign handoff owner before 22 Dec.",
    },
    {
      key: "flow-casual-rejected-rohan",
      employeeId: rohan.id,
      leaveTypeKey: "casual",
      startYmd: "2026-11-18",
      endYmd: "2026-11-18",
      dayCount: "1.00",
      reason: "[flow-casual-rejected-rohan] Mid-week personal leave",
      status: "rejected",
      decidedById: kavya.id,
      decisionNote: "Production release day requires full web engineering coverage",
    },
    {
      key: "flow-casual-cancelled-vikram",
      employeeId: vikram.id,
      leaveTypeKey: "casual",
      startYmd: "2026-12-12",
      endYmd: "2026-12-12",
      dayCount: "1.00",
      reason: "[flow-casual-cancelled-vikram] Rescheduled appointment",
      status: "cancelled",
    },
  ];

  if (abcd) {
    leaveSeeds.push({
      key: "flow-casual-pending-abcd",
      employeeId: abcd.id,
      leaveTypeKey: "casual",
      startYmd: "2026-12-21",
      endYmd: "2026-12-21",
      dayCount: "1.00",
      reason: "[flow-casual-pending-abcd] Year-end family visit",
      status: "pending",
    });
  }

  for (const ls of leaveSeeds) {
    const leaveTypeId = leaveTypeByKey.get(ls.leaveTypeKey)!.id;
    const existing = await prisma.leaveApplication.findFirst({
      where: { employeeId: ls.employeeId, reason: { contains: `[${ls.key}]` } },
    });
    if (!existing) {
      const app = await prisma.leaveApplication.create({
        data: {
          id: newId(),
          employeeId: ls.employeeId,
          leaveTypeId,
          startDate: utcDate(ls.startYmd),
          endDate: utcDate(ls.endYmd),
          startHalfDay: ls.startHalfDay ?? false,
          endHalfDay: ls.endHalfDay ?? false,
          dayCount: ls.dayCount,
          reason: ls.reason,
          documentFileId: ls.documentFileId ?? null,
          status: ls.status,
          decidedById: ls.decidedById ?? null,
          decisionNote: ls.decisionNote ?? null,
          clarificationNote: ls.clarificationNote ?? null,
        },
      });
      if (ls.status === "approved") {
        await prisma.leaveLedger.create({
          data: {
            id: newId(),
            employeeId: ls.employeeId,
            leaveTypeId,
            entryType: "debit",
            days: ls.dayCount,
            reason: `Leave approved: ${ls.leaveTypeKey}`,
            leaveApplicationId: app.id,
            createdById: ls.decidedById ?? anita.id,
          },
        });
      }
    }
  }

  // 5. Smart Attendance (Nov 2026 + Dec 1..8 2026) & Attendance Corrections
  const holidays = await prisma.holiday.findMany();
  const holidayYmds = new Set(holidays.map((h) => h.holidayDate.toISOString().slice(0, 10)));

  function workingDatesBetween(fromYmd: string, toYmd: string): string[] {
    const out: string[] = [];
    let cur = utcDate(fromYmd);
    const end = utcDate(toYmd);
    while (cur.getTime() <= end.getTime()) {
      const ymd = cur.toISOString().slice(0, 10);
      const wd = cur.getUTCDay(); // 0 = Sun
      if (wd !== 0 && !holidayYmds.has(ymd)) out.push(ymd);
      cur = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth(), cur.getUTCDate() + 1));
    }
    return out;
  }

  const attendanceDates = [
    ...workingDatesBetween("2026-11-16", "2026-11-30"),
    ...workingDatesBetween("2026-12-01", "2026-12-07"),
  ];
  const coreAttendanceEmps = [anita, kavya, rohan, neha, vikram, ...(priti ? [priti] : []), ...(abcd ? [abcd] : [])];

  for (const emp of coreAttendanceEmps) {
    for (let i = 0; i < attendanceDates.length; i++) {
      const ymd = attendanceDates[i]!;
      const workDate = utcDate(ymd);
      const existing = await prisma.attendance.findUnique({
        where: { employeeId_workDate: { employeeId: emp.id, workDate } },
      });
      if (existing) continue;

      // Match approved leaves cleanly
      if (emp.id === rohan.id && ymd === "2026-12-02") {
        await prisma.attendance.create({
          data: {
            id: newId(),
            employeeId: emp.id,
            workDate,
            checkInAt: istStamp(ymd, "14:00"),
            checkOutAt: istStamp(ymd, "18:15"),
            workedHours: "4.25",
            status: "half_day",
            lateMinutes: 0,
            policyId: policy.id,
          },
        });
        continue;
      }
      if (emp.id === neha.id && ymd === "2026-12-03") {
        await prisma.attendance.create({
          data: {
            id: newId(),
            employeeId: emp.id,
            workDate,
            status: "on_leave",
            policyId: policy.id,
          },
        });
        continue;
      }
      if (emp.id === vikram.id && (ymd === "2026-11-26" || ymd === "2026-11-27" || ymd === "2026-12-01")) {
        await prisma.attendance.create({
          data: {
            id: newId(),
            employeeId: emp.id,
            workDate,
            status: "on_leave",
            policyId: policy.id,
          },
        });
        continue;
      }

      // Variation: late day, missing checkout on Dec 7 for Rohan, normal present otherwise
      if (emp.id === rohan.id && ymd === "2026-12-07") {
        await prisma.attendance.create({
          data: {
            id: newId(),
            employeeId: emp.id,
            workDate,
            checkInAt: istStamp(ymd, "09:28"),
            checkOutAt: null,
            status: "present",
            lateMinutes: 0,
            missingCheckout: true,
            policyId: policy.id,
          },
        });
        continue;
      }

      const isLate = (emp.id === rohan.id && ymd === "2026-11-24") || (emp.id === vikram.id && ymd === "2026-12-04");
      await prisma.attendance.create({
        data: {
          id: newId(),
          employeeId: emp.id,
          workDate,
          checkInAt: istStamp(ymd, isLate ? "10:02" : "09:25"),
          checkOutAt: istStamp(ymd, "18:15"),
          workedHours: isLate ? "7.72" : "8.33",
          status: isLate ? "late" : "present",
          lateMinutes: isLate ? 32 : 0,
          missingCheckout: false,
          policyId: policy.id,
        },
      });
    }
  }

  // Today's check-in for Rohan & Kavya & Anita so Today status card looks live
  const todayYmd = "2026-12-08";
  for (const emp of [anita, kavya, rohan]) {
    const workDate = utcDate(todayYmd);
    const existingToday = await prisma.attendance.findUnique({
      where: { employeeId_workDate: { employeeId: emp.id, workDate } },
    });
    if (!existingToday) {
      await prisma.attendance.create({
        data: {
          id: newId(),
          employeeId: emp.id,
          workDate,
          checkInAt: istStamp(todayYmd, "09:24"),
          status: "present",
          lateMinutes: 0,
          missingCheckout: false,
          policyId: policy.id,
        },
      });
    }
  }

  // Attendance Corrections (pending, approved, rejected)
  const rohanDec7Att = await prisma.attendance.findUnique({
    where: { employeeId_workDate: { employeeId: rohan.id, workDate: utcDate("2026-12-07") } },
  });
  if (rohanDec7Att) {
    const existingCorr = await prisma.attendanceCorrection.findFirst({
      where: { attendanceId: rohanDec7Att.id },
    });
    if (!existingCorr) {
      await prisma.attendanceCorrection.create({
        data: {
          id: newId(),
          attendanceId: rohanDec7Att.id,
          employeeId: rohan.id,
          proposedCheckInAt: istStamp("2026-12-07", "09:28"),
          proposedCheckOutAt: istStamp("2026-12-07", "18:20"),
          reason: "Forgot to click Check Out before leaving after sprint demo",
          status: "pending",
        },
      });
    }
  }

  const nehaDec5Att = await prisma.attendance.findUnique({
    where: { employeeId_workDate: { employeeId: neha.id, workDate: utcDate("2026-12-05") } },
  });
  if (nehaDec5Att) {
    const existingCorr = await prisma.attendanceCorrection.findFirst({
      where: { attendanceId: nehaDec5Att.id },
    });
    if (!existingCorr) {
      await prisma.attendanceCorrection.create({
        data: {
          id: newId(),
          attendanceId: nehaDec5Att.id,
          employeeId: neha.id,
          proposedCheckInAt: istStamp("2026-12-05", "09:30"),
          proposedCheckOutAt: istStamp("2026-12-05", "18:10"),
          reason: "Power outage delayed biometric sync",
          status: "approved",
          decidedById: kavya.id,
          decisionNote: "Verified with standup call log",
        },
      });
    }
  }

  // 6. Full Task Lifecycle + Evidence + Quality Reviews + Rework
  const criteria = await prisma.qualityCriterion.findMany({
    where: { deletedAt: null, isActive: true },
    orderBy: { name: "asc" },
  });

  async function upsertFlowTask(input: {
    code: string;
    title: string;
    description: string;
    departmentId: string;
    projectId: string;
    categoryId: string;
    complexityKey: string;
    status: string;
    priority: string;
    creatorId: string;
    isProposal?: boolean;
    estimate: string;
    startYmd: string;
    deadlineYmd: string;
    firstSubmittedAt?: Date | null;
    finalApprovedAt?: Date | null;
    assignees: Array<{ employeeId: string; share: string; allocated: string }>;
  }) {
    let task = await prisma.task.findUnique({ where: { code: input.code } });
    if (!task) {
      task = await prisma.task.create({
        data: {
          id: newId(),
          code: input.code,
          title: input.title,
          description: input.description,
          departmentId: input.departmentId,
          projectId: input.projectId,
          categoryId: input.categoryId,
          complexityLevelId: cxByKey.get(input.complexityKey) ?? complexities[0]?.id,
          status: input.status,
          priority: input.priority,
          creatorId: input.creatorId,
          isProposal: input.isProposal ?? false,
          originalEstimateHours: input.estimate,
          currentEstimateHours: input.estimate,
          startDate: utcDate(input.startYmd),
          originalDeadline: utcDate(input.deadlineYmd),
          currentDeadline: utcDate(input.deadlineYmd),
          firstSubmittedAt: input.firstSubmittedAt ?? null,
          finalApprovedAt: input.finalApprovedAt ?? null,
        },
      });
      for (const a of input.assignees) {
        await prisma.taskAssignment.create({
          data: {
            id: newId(),
            taskId: task.id,
            employeeId: a.employeeId,
            allocatedHours: a.allocated,
            contributionShare: a.share,
          },
        });
      }
    }
    return task;
  }

  const tskFlow1 = await upsertFlowTask({
    code: "TSK-FLOW-001",
    title: "Build RBAC Permission Audit Drawer",
    description: "Implement department & self scope preview inside settings user management.",
    departmentId: webDept.id,
    projectId: prjDemo.id,
    categoryId: featureCat.id,
    complexityKey: "M",
    status: "approved",
    priority: "high",
    creatorId: kavya.id,
    estimate: "8.00",
    startYmd: "2026-12-01",
    deadlineYmd: "2026-12-12",
    firstSubmittedAt: istStamp("2026-12-04", "16:30"),
    finalApprovedAt: istStamp("2026-12-05", "11:00"),
    assignees: [{ employeeId: rohan.id, share: "1.0000", allocated: "8.00" }],
  });

  const tskFlow2 = await upsertFlowTask({
    code: "TSK-FLOW-002",
    title: "Optimize Attendance Monthly Heatmap Query",
    description: "Reduce employee monthly calendar round-trips to a single aggregate query.",
    departmentId: webDept.id,
    projectId: prjDemo.id,
    categoryId: featureCat.id,
    complexityKey: "L",
    status: "approved",
    priority: "medium",
    creatorId: kavya.id,
    estimate: "10.00",
    startYmd: "2026-11-17",
    deadlineYmd: "2026-11-28",
    firstSubmittedAt: istStamp("2026-11-24", "17:00"),
    finalApprovedAt: istStamp("2026-11-25", "14:00"),
    assignees: [{ employeeId: rohan.id, share: "1.0000", allocated: "10.00" }],
  });

  const tskFlow3 = await upsertFlowTask({
    code: "TSK-FLOW-003",
    title: "Fix CSV Export UTF-8 BOM Header",
    description: "Ensure Excel opens UTF-8 department names without encoding artifacts.",
    departmentId: webDept.id,
    projectId: prjDemo.id,
    categoryId: bugCat.id,
    complexityKey: "S",
    status: "approved",
    priority: "medium",
    creatorId: kavya.id,
    estimate: "6.00",
    startYmd: "2026-12-01",
    deadlineYmd: "2026-12-04", // Intentionally earlier so deadline adherence shows a late task alongside on-time tasks
    firstSubmittedAt: istStamp("2026-12-05", "12:00"),
    finalApprovedAt: istStamp("2026-12-06", "15:30"),
    assignees: [{ employeeId: neha.id, share: "1.0000", allocated: "6.00" }],
  });

  const tskFlow4 = await upsertFlowTask({
    code: "TSK-FLOW-004",
    title: "Publish Q4 Case Study Landing Copy",
    description: "Draft and finalize enterprise onboarding case study page.",
    departmentId: mktDept.id,
    projectId: prjClient.id,
    categoryId: contentCat.id,
    complexityKey: "M",
    status: "approved",
    priority: "high",
    creatorId: priti?.id ?? anita.id,
    estimate: "5.00",
    startYmd: "2026-12-02",
    deadlineYmd: "2026-12-11",
    firstSubmittedAt: istStamp("2026-12-04", "15:00"),
    finalApprovedAt: istStamp("2026-12-05", "10:00"),
    assignees: [{ employeeId: vikram.id, share: "1.0000", allocated: "5.00" }],
  });

  const tskFlow5 = await upsertFlowTask({
    code: "TSK-FLOW-005",
    title: "Implement Leave Document Preview Modal",
    description: "Add inline verification preview for medical attachments during approval.",
    departmentId: webDept.id,
    projectId: prjDemo.id,
    categoryId: featureCat.id,
    complexityKey: "M",
    status: "submitted_for_review",
    priority: "high",
    creatorId: kavya.id,
    estimate: "8.00",
    startYmd: "2026-12-05",
    deadlineYmd: "2026-12-14",
    firstSubmittedAt: istStamp("2026-12-08", "10:30"),
    assignees: [{ employeeId: rohan.id, share: "1.0000", allocated: "8.00" }],
  });

  const tskFlow6 = await upsertFlowTask({
    code: "TSK-FLOW-006",
    title: "Update Hero Pricing Table Copy",
    description: "Client revised annual tier wording after initial submission.",
    departmentId: webDept.id,
    projectId: prjDemo.id,
    categoryId: featureCat.id,
    complexityKey: "S",
    status: "rework_required",
    priority: "medium",
    creatorId: anita.id,
    estimate: "4.00",
    startYmd: "2026-12-03",
    deadlineYmd: "2026-12-13",
    firstSubmittedAt: istStamp("2026-12-06", "14:00"),
    assignees: [{ employeeId: rohan.id, share: "1.0000", allocated: "4.00" }],
  });

  const tskFlow7 = await upsertFlowTask({
    code: "TSK-FLOW-007",
    title: "Social Ad Creative Variants Set B",
    description: "Deliver 4 LinkedIn carousel slides for campaign launch.",
    departmentId: mktDept.id,
    projectId: prjClient.id,
    categoryId: contentCat.id,
    complexityKey: "M",
    status: "submitted_for_review",
    priority: "medium",
    creatorId: priti?.id ?? anita.id,
    estimate: "6.00",
    startYmd: "2026-12-04",
    deadlineYmd: "2026-12-15",
    firstSubmittedAt: istStamp("2026-12-08", "11:00"),
    assignees: [{ employeeId: vikram.id, share: "1.0000", allocated: "6.00" }],
  });

  const tskFlow8 = await upsertFlowTask({
    code: "TSK-FLOW-008",
    title: "Sprint Architecture & API Contract Review",
    description: "Cross-review Q1 API contracts with lead developer.",
    departmentId: webDept.id,
    projectId: prjDemo.id,
    categoryId: featureCat.id,
    complexityKey: "M",
    status: "in_progress",
    priority: "medium",
    creatorId: anita.id,
    estimate: "8.00",
    startYmd: "2026-12-06",
    deadlineYmd: "2026-12-18",
    assignees: [
      { employeeId: kavya.id, share: "0.6000", allocated: "4.80" },
      { employeeId: rohan.id, share: "0.4000", allocated: "3.20" },
    ],
  });

  const tskFlow9 = await upsertFlowTask({
    code: "TSK-FLOW-009",
    title: "Launch Newsletter Drip Sequence",
    description: "Waiting on Q4 case study URL confirmation before email schedule.",
    departmentId: mktDept.id,
    projectId: prjClient.id,
    categoryId: contentCat.id,
    complexityKey: "S",
    status: "on_hold",
    priority: "low",
    creatorId: priti?.id ?? anita.id,
    estimate: "4.00",
    startYmd: "2026-12-06",
    deadlineYmd: "2026-12-20",
    assignees: [{ employeeId: vikram.id, share: "1.0000", allocated: "4.00" }],
  });

  await upsertFlowTask({
    code: "TSK-PROP-002",
    title: "Automate Weekly Marketing UTM Health Audit",
    description: "Proposal raised by Vikram to detect broken campaign tracking tags.",
    departmentId: mktDept.id,
    projectId: prjClient.id,
    categoryId: contentCat.id,
    complexityKey: "S",
    status: "pending_approval",
    priority: "medium",
    creatorId: vikram.id,
    isProposal: true,
    estimate: "5.00",
    startYmd: "2026-12-08",
    deadlineYmd: "2026-12-24",
    assignees: [],
  });

  // Dependency, Subtasks, Checklist & Comments
  await prisma.taskDependency.upsert({
    where: { taskId_dependsOnTaskId: { taskId: tskFlow9.id, dependsOnTaskId: tskFlow4.id } },
    create: { taskId: tskFlow9.id, dependsOnTaskId: tskFlow4.id },
    update: {},
  });

  if ((await prisma.subtask.count({ where: { taskId: tskFlow1.id } })) === 0) {
    await prisma.subtask.createMany({
      data: [
        { id: newId(), taskId: tskFlow1.id, title: "Add scope badge chips", isDone: true, sortOrder: 1 },
        { id: newId(), taskId: tskFlow1.id, title: "Add role reset modal audit row", isDone: true, sortOrder: 2 },
      ],
    });
  }
  if ((await prisma.taskChecklistItem.count({ where: { taskId: tskFlow5.id } })) === 0) {
    await prisma.taskChecklistItem.createMany({
      data: [
        { id: newId(), taskId: tskFlow5.id, label: "MIME type validation", isMandatory: true, isDone: true, sortOrder: 1 },
        { id: newId(), taskId: tskFlow5.id, label: "Keyboard Escape close check", isMandatory: true, isDone: true, sortOrder: 2 },
      ],
    });
  }
  if ((await prisma.taskComment.count({ where: { taskId: tskFlow5.id } })) === 0) {
    await prisma.taskComment.create({
      data: {
        id: newId(),
        taskId: tskFlow5.id,
        authorId: rohan.id,
        body: "Evidence PR URL and screenshot attached — ready for quality review.",
      },
    });
  }

  // Evidence items (URL + PNG file) for submitted / approved tasks
  const evidencePng = await storeFileAsset({
    subdir: "evidence",
    ownerType: "Task",
    ownerId: tskFlow5.id,
    uploadedById: rohanUser.id,
    originalName: "evidence-leave-preview.png",
    bytes: pngBuffer,
  });

  for (const ev of [
    { taskId: tskFlow1.id, cycleNo: 1, type: "pr", url: "https://github.com/aarambhgrow/agpm/pull/101", addedById: rohan.id },
    { taskId: tskFlow2.id, cycleNo: 1, type: "pr", url: "https://github.com/aarambhgrow/agpm/pull/88", addedById: rohan.id },
    { taskId: tskFlow3.id, cycleNo: 1, type: "pr", url: "https://github.com/aarambhgrow/agpm/pull/96", addedById: neha.id },
    { taskId: tskFlow3.id, cycleNo: 2, type: "pr", url: "https://github.com/aarambhgrow/agpm/pull/99", addedById: neha.id },
    { taskId: tskFlow4.id, cycleNo: 1, type: "live_url", url: "https://aarambhgrow.example.com/case-study-q4", addedById: vikram.id },
    { taskId: tskFlow5.id, cycleNo: 1, type: "pr", url: "https://github.com/aarambhgrow/agpm/pull/108", addedById: rohan.id },
    { taskId: tskFlow5.id, cycleNo: 1, type: "screenshot", fileAssetId: evidencePng.id, addedById: rohan.id },
    { taskId: tskFlow6.id, cycleNo: 1, type: "live_url", url: "https://staging.aarambhgrow.example.com/pricing", addedById: rohan.id },
    { taskId: tskFlow7.id, cycleNo: 1, type: "content_document", url: "https://docs.aarambhgrow.example.com/q4-linkedin-deck", addedById: vikram.id },
  ]) {
    const exists = await prisma.evidenceItem.findFirst({
      where: {
        taskId: ev.taskId,
        cycleNo: ev.cycleNo,
        type: ev.type,
      },
    });
    if (!exists) {
      await prisma.evidenceItem.create({
        data: {
          id: newId(),
          taskId: ev.taskId,
          cycleNo: ev.cycleNo,
          type: ev.type,
          url: ev.url ?? null,
          fileAssetId: ev.fileAssetId ?? null,
          addedById: ev.addedById,
        },
      });
    }
  }

  // Quality Reviews & Rework Records
  async function ensureReview(opts: {
    taskId: string;
    cycleNo: number;
    reviewerId: string;
    decision: "approved" | "rework";
    starsList: number[];
    isFirstPass: boolean;
    feedback: string;
    submittedAt: Date;
    reviewedAt: Date;
    rework?: {
      reasonCode: string;
      reason: string;
      employeeCaused: boolean;
      reworkHours: string;
      resubmittedAt?: Date;
      attributionIds: string[];
    };
  }) {
    const existing = await prisma.qualityReview.findUnique({
      where: { taskId_cycleNo: { taskId: opts.taskId, cycleNo: opts.cycleNo } },
    });
    if (existing) return existing;

    const avgStars = opts.starsList.reduce((s, v) => s + v, 0) / Math.max(1, opts.starsList.length);
    const overallScore = Number(((avgStars / 5) * 100).toFixed(2));
    const rev = await prisma.qualityReview.create({
      data: {
        id: newId(),
        taskId: opts.taskId,
        cycleNo: opts.cycleNo,
        reviewerId: opts.reviewerId,
        decision: opts.decision,
        overallStars: avgStars.toFixed(2),
        overallScore: overallScore.toFixed(2),
        isFirstPass: opts.isFirstPass,
        feedback: opts.feedback,
        submittedAt: opts.submittedAt,
        reviewedAt: opts.reviewedAt,
        scores: {
          create: criteria.map((c, idx) => ({
            criterionId: c.id,
            stars: opts.starsList[idx % opts.starsList.length] ?? 4,
          })),
        },
      },
    });

    if (opts.rework) {
      await prisma.reworkRecord.create({
        data: {
          id: newId(),
          reviewId: rev.id,
          taskId: opts.taskId,
          reasonCode: opts.rework.reasonCode,
          reason: opts.rework.reason,
          employeeCaused: opts.rework.employeeCaused,
          reworkHours: opts.rework.reworkHours,
          requestedAt: opts.reviewedAt,
          resubmittedAt: opts.rework.resubmittedAt ?? null,
          attributions: {
            create: opts.rework.attributionIds.map((employeeId) => ({ employeeId })),
          },
        },
      });
    }
    return rev;
  }

  await ensureReview({
    taskId: tskFlow1.id,
    cycleNo: 1,
    reviewerId: kavya.id,
    decision: "approved",
    starsList: [5, 5, 5, 4],
    isFirstPass: true,
    feedback: "Clean permission badge breakdown and verified unit specs.",
    submittedAt: istStamp("2026-12-04", "16:30"),
    reviewedAt: istStamp("2026-12-05", "11:00"),
  });

  await ensureReview({
    taskId: tskFlow2.id,
    cycleNo: 1,
    reviewerId: kavya.id,
    decision: "approved",
    starsList: [5, 4, 5, 4],
    isFirstPass: true,
    feedback: "Strong query optimization for heatmap loading.",
    submittedAt: istStamp("2026-11-24", "17:00"),
    reviewedAt: istStamp("2026-11-25", "14:00"),
  });

  await ensureReview({
    taskId: tskFlow3.id,
    cycleNo: 1,
    reviewerId: kavya.id,
    decision: "rework",
    starsList: [3, 3, 4, 3],
    isFirstPass: true,
    feedback: "BOM prefix missing on Excel worksheet fallback.",
    submittedAt: istStamp("2026-12-05", "12:00"),
    reviewedAt: istStamp("2026-12-05", "16:00"),
    rework: {
      reasonCode: "incomplete_work",
      reason: "Incomplete work: BOM prefix missing on CSV/Excel fallback",
      employeeCaused: true,
      reworkHours: "1.50",
      resubmittedAt: istStamp("2026-12-06", "11:30"),
      attributionIds: [neha.id],
    },
  });

  await ensureReview({
    taskId: tskFlow3.id,
    cycleNo: 2,
    reviewerId: kavya.id,
    decision: "approved",
    starsList: [4, 4, 5, 4],
    isFirstPass: false,
    feedback: "BOM fix verified in Excel export.",
    submittedAt: istStamp("2026-12-06", "11:30"),
    reviewedAt: istStamp("2026-12-06", "15:30"),
  });

  await ensureReview({
    taskId: tskFlow4.id,
    cycleNo: 1,
    reviewerId: priti?.id ?? anita.id,
    decision: "approved",
    starsList: [5, 5, 4, 5],
    isFirstPass: true,
    feedback: "Messaging matches Q4 positioning brief.",
    submittedAt: istStamp("2026-12-04", "15:00"),
    reviewedAt: istStamp("2026-12-05", "10:00"),
  });

  await ensureReview({
    taskId: tskFlow6.id,
    cycleNo: 1,
    reviewerId: anita.id,
    decision: "rework",
    starsList: [4, 3, 4, 4],
    isFirstPass: true,
    feedback: "Client updated annual pricing tier bullets after submission.",
    submittedAt: istStamp("2026-12-06", "14:00"),
    reviewedAt: istStamp("2026-12-07", "10:00"),
    rework: {
      reasonCode: "client_change",
      reason: "Client change: Updated pricing tier copy requested by client",
      employeeCaused: false,
      reworkHours: "1.00",
      attributionIds: [rohan.id],
    },
  });

  // 7. Timesheets + Entries + Timer Sessions (Nov + Dec weeks)
  const timeCats = await prisma.timeCategory.findMany();
  const productiveCat = timeCats.find((c) => c.key === "productive") ?? timeCats[0]!;
  const meetingCat = timeCats.find((c) => c.key === "internal_meeting") ?? timeCats[0]!;

  async function ensureTimesheetWithEntries(opts: {
    employeeId: string;
    weekStartYmd: string;
    status: "draft" | "submitted" | "approved" | "correction_requested";
    approverId?: string;
    comment?: string;
    entries: Array<{
      ymd: string;
      startHhMm: string;
      endHhMm: string;
      hours: string;
      taskId: string | null;
      timeCategoryId: string;
      source: "timer" | "manual";
      description: string;
      manualReason?: string;
    }>;
  }) {
    const weekStart = utcDate(opts.weekStartYmd);
    const existing = await prisma.timesheet.findUnique({
      where: { employeeId_weekStart: { employeeId: opts.employeeId, weekStart } },
      include: { entries: true },
    });
    if (existing && existing.entries.length > 0) return existing;

    const sheet =
      existing ??
      (await prisma.timesheet.create({
        data: {
          id: newId(),
          employeeId: opts.employeeId,
          weekStart,
          status: opts.status,
          submittedAt: opts.status === "draft" ? null : new Date(),
        },
        include: { entries: true },
      }));

    if (existing && existing.status !== opts.status) {
      await prisma.timesheet.update({
        where: { id: sheet.id },
        data: {
          status: opts.status,
          submittedAt: opts.status === "draft" ? null : new Date(),
        },
      });
    }

    for (const e of opts.entries) {
      let timerSessionId: string | null = null;
      const startAt = istStamp(e.ymd, e.startHhMm);
      const endAt = istStamp(e.ymd, e.endHhMm);

      if (e.source === "timer") {
        const tsId = newId();
        await prisma.timerSession.create({
          data: {
            id: tsId,
            employeeId: opts.employeeId,
            taskId: e.taskId,
            timeCategoryId: e.timeCategoryId,
            status: "stopped",
            activeSlot: null,
            startedAt: startAt,
            endedAt: endAt,
            confirmedEndAt: endAt,
            description: e.description,
            segments: {
              create: [{ id: newId(), startedAt: startAt, endedAt: endAt }],
            },
          },
        });
        timerSessionId = tsId;
      }

      await prisma.timesheetEntry.create({
        data: {
          id: newId(),
          timesheetId: sheet.id,
          employeeId: opts.employeeId,
          workDate: utcDate(e.ymd),
          taskId: e.taskId,
          timeCategoryId: e.timeCategoryId,
          timerSessionId,
          startAt,
          endAt,
          durationHours: e.hours,
          source: e.source,
          manualReason: e.manualReason ?? null,
          description: e.description,
        },
      });
    }

    if (opts.status !== "draft") {
      await prisma.timesheetApproval.create({
        data: {
          id: newId(),
          timesheetId: sheet.id,
          action: "submitted",
          actorId: opts.employeeId,
        },
      });
      if (opts.approverId && (opts.status === "approved" || opts.status === "correction_requested")) {
        await prisma.timesheetApproval.create({
          data: {
            id: newId(),
            timesheetId: sheet.id,
            action: opts.status,
            actorId: opts.approverId,
            comment: opts.comment ?? null,
          },
        });
      }
    }
    return sheet;
  }

  // Nov weeks (approved)
  await ensureTimesheetWithEntries({
    employeeId: rohan.id,
    weekStartYmd: "2026-11-23",
    status: "approved",
    approverId: kavya.id,
    comment: "Approved Nov sprint week",
    entries: [
      { ymd: "2026-11-23", startHhMm: "09:30", endHhMm: "14:30", hours: "5.00", taskId: tskFlow2.id, timeCategoryId: productiveCat.id, source: "timer", description: "Heatmap aggregation pipeline" },
      { ymd: "2026-11-24", startHhMm: "10:05", endHhMm: "14:35", hours: "4.50", taskId: tskFlow2.id, timeCategoryId: productiveCat.id, source: "timer", description: "Heatmap indexing and cache tests" },
      { ymd: "2026-11-25", startHhMm: "10:00", endHhMm: "12:00", hours: "2.00", taskId: null, timeCategoryId: meetingCat.id, source: "manual", description: "Weekly engineering sync", manualReason: "Biometric/calendar logged meeting" },
    ],
  });

  await ensureTimesheetWithEntries({
    employeeId: rohan.id,
    weekStartYmd: "2026-11-30",
    status: "approved",
    approverId: kavya.id,
    comment: "Approved Dec W1",
    entries: [
      { ymd: "2026-12-01", startHhMm: "09:30", endHhMm: "13:30", hours: "4.00", taskId: tskFlow1.id, timeCategoryId: productiveCat.id, source: "timer", description: "RBAC drawer UI" },
      { ymd: "2026-12-03", startHhMm: "09:30", endHhMm: "13:00", hours: "3.50", taskId: tskFlow1.id, timeCategoryId: productiveCat.id, source: "timer", description: "RBAC scope unit coverage" },
      { ymd: "2026-12-04", startHhMm: "10:00", endHhMm: "14:00", hours: "4.00", taskId: tskFlow6.id, timeCategoryId: productiveCat.id, source: "timer", description: "Pricing copy implementation" },
    ],
  });

  // Current week (draft for Rohan so he can log & submit)
  await ensureTimesheetWithEntries({
    employeeId: rohan.id,
    weekStartYmd: "2026-12-07",
    status: "draft",
    entries: [
      { ymd: "2026-12-07", startHhMm: "09:30", endHhMm: "15:30", hours: "6.00", taskId: tskFlow5.id, timeCategoryId: productiveCat.id, source: "timer", description: "Leave attachment preview modal" },
      { ymd: "2026-12-08", startHhMm: "09:30", endHhMm: "11:30", hours: "2.00", taskId: tskFlow8.id, timeCategoryId: productiveCat.id, source: "timer", description: "API contract review pairing" },
    ],
  });

  // Neha: submitted week waiting approval in /timesheets
  await ensureTimesheetWithEntries({
    employeeId: neha.id,
    weekStartYmd: "2026-11-30",
    status: "submitted",
    entries: [
      { ymd: "2026-12-01", startHhMm: "09:30", endHhMm: "15:30", hours: "6.00", taskId: tskFlow3.id, timeCategoryId: productiveCat.id, source: "timer", description: "Investigate CSV encoding issue" },
      { ymd: "2026-12-06", startHhMm: "10:00", endHhMm: "11:30", hours: "1.50", taskId: tskFlow3.id, timeCategoryId: productiveCat.id, source: "timer", description: "Rework BOM header fix" },
    ],
  });

  // Vikram: approved Nov + correction_requested Dec W1
  await ensureTimesheetWithEntries({
    employeeId: vikram.id,
    weekStartYmd: "2026-11-23",
    status: "approved",
    approverId: priti?.id ?? anita.id,
    entries: [
      { ymd: "2026-11-24", startHhMm: "09:30", endHhMm: "15:30", hours: "6.00", taskId: tskFlow4.id, timeCategoryId: productiveCat.id, source: "timer", description: "Draft case study outline" },
    ],
  });

  await ensureTimesheetWithEntries({
    employeeId: vikram.id,
    weekStartYmd: "2026-11-30",
    status: "correction_requested",
    approverId: priti?.id ?? anita.id,
    comment: "Please split client creative hours from campaign deck task.",
    entries: [
      { ymd: "2026-12-02", startHhMm: "09:30", endHhMm: "14:30", hours: "5.00", taskId: tskFlow4.id, timeCategoryId: productiveCat.id, source: "timer", description: "Finalize landing copy" },
      { ymd: "2026-12-04", startHhMm: "10:00", endHhMm: "14:00", hours: "4.00", taskId: tskFlow7.id, timeCategoryId: productiveCat.id, source: "timer", description: "LinkedIn carousel draft" },
    ],
  });

  // Kavya: approved Dec W1
  await ensureTimesheetWithEntries({
    employeeId: kavya.id,
    weekStartYmd: "2026-11-30",
    status: "approved",
    approverId: anita.id,
    entries: [
      { ymd: "2026-12-02", startHhMm: "09:30", endHhMm: "14:30", hours: "5.00", taskId: tskFlow8.id, timeCategoryId: productiveCat.id, source: "timer", description: "Architecture prep" },
      { ymd: "2026-12-05", startHhMm: "10:00", endHhMm: "12:00", hours: "2.00", taskId: null, timeCategoryId: meetingCat.id, source: "manual", description: "Department reviews", manualReason: "Sprint quality reviews" },
    ],
  });

  await recomputeTasksActualHours([
    tskFlow1.id,
    tskFlow2.id,
    tskFlow3.id,
    tskFlow4.id,
    tskFlow5.id,
    tskFlow6.id,
    tskFlow7.id,
    tskFlow8.id,
  ]);

  // 8. KPI Targets, Manager Ratings, Evaluations & Monthly Appraisals (2026-11 + 2026-12)
  const taskTargetDef = await prisma.kPIDefinition.findUniqueOrThrow({ where: { key: "task_target" } });

  async function ensureKpiTargetAndRating(opts: {
    employeeId: string;
    periodMonth: string;
    baseValue: string;
    rating: number;
    notes: string;
    ratedById: string;
  }) {
    const existingTarget = await prisma.kPITarget.findFirst({
      where: { employeeId: opts.employeeId, kpiDefinitionId: taskTargetDef.id, periodMonth: opts.periodMonth },
    });
    if (!existingTarget) {
      await prisma.kPITarget.create({
        data: {
          id: newId(),
          employeeId: opts.employeeId,
          kpiDefinitionId: taskTargetDef.id,
          periodMonth: opts.periodMonth,
          targetType: "hours",
          baseValue: opts.baseValue,
          status: "locked",
          proposedById: opts.ratedById,
          approvedById: anita.id,
        },
      });
    }
    await prisma.managerRating.upsert({
      where: { employeeId_periodMonth: { employeeId: opts.employeeId, periodMonth: opts.periodMonth } },
      create: {
        id: newId(),
        employeeId: opts.employeeId,
        periodMonth: opts.periodMonth,
        rating: opts.rating,
        notes: opts.notes,
        ratedById: opts.ratedById,
      },
      update: {},
    });
  }

  for (const periodMonth of ["2026-11", "2026-12"]) {
    await ensureKpiTargetAndRating({
      employeeId: rohan.id,
      periodMonth,
      baseValue: "100.0000",
      rating: 5,
      notes: "Proactive engineering execution and clear code reviews.",
      ratedById: kavya.id,
    });
    await ensureKpiTargetAndRating({
      employeeId: neha.id,
      periodMonth,
      baseValue: "80.0000",
      rating: 4,
      notes: "Reliable turnaround and solid collaboration.",
      ratedById: kavya.id,
    });
    await ensureKpiTargetAndRating({
      employeeId: vikram.id,
      periodMonth,
      baseValue: "80.0000",
      rating: 4,
      notes: "Consistent campaign delivery.",
      ratedById: priti?.id ?? anita.id,
    });
    await ensureKpiTargetAndRating({
      employeeId: kavya.id,
      periodMonth,
      baseValue: "60.0000",
      rating: 5,
      notes: "Effective team coordination and timely quality reviews.",
      ratedById: anita.id,
    });
    if (priti) {
      await ensureKpiTargetAndRating({
        employeeId: priti.id,
        periodMonth,
        baseValue: "60.0000",
        rating: 4,
        notes: "Good campaign supervision across Digital Marketing.",
        ratedById: anita.id,
      });
    }
  }

  // Calculate evaluations & set realistic appraisal workflow states
  const appraisalPlan: Array<{
    employeeId: string;
    periodMonth: string;
    targetStatus: "calculated" | "approved" | "published" | "acknowledged";
    employeeComment?: string;
    strengthFeedback?: string;
    improvementFeedback?: string;
  }> = [
    {
      employeeId: rohan.id,
      periodMonth: "2026-11",
      targetStatus: "acknowledged",
      employeeComment: "Thank you for the feedback — looking forward to Q1 architecture ownership.",
      strengthFeedback: "Delivered query optimization ahead of deadline with high quality score.",
      improvementFeedback: "Check out timers promptly before end of day.",
    },
    {
      employeeId: neha.id,
      periodMonth: "2026-11",
      targetStatus: "published",
      strengthFeedback: "Strong responsiveness on bug fixes.",
      improvementFeedback: "Double-check edge-case encoding before first submission.",
    },
    {
      employeeId: vikram.id,
      periodMonth: "2026-11",
      targetStatus: "published",
      strengthFeedback: "Clear messaging structure on enterprise briefs.",
    },
    {
      employeeId: kavya.id,
      periodMonth: "2026-11",
      targetStatus: "approved",
      strengthFeedback: "High review turnaround discipline.",
    },
    {
      employeeId: rohan.id,
      periodMonth: "2026-12",
      targetStatus: "published",
      strengthFeedback: "RBAC drawer shipped on time with 4.75/5 quality score.",
      improvementFeedback: "Keep daily timesheet entries synced.",
    },
    {
      employeeId: neha.id,
      periodMonth: "2026-12",
      targetStatus: "approved",
      strengthFeedback: "Quick resolution on UTF-8 export rework cycle.",
    },
    {
      employeeId: vikram.id,
      periodMonth: "2026-12",
      targetStatus: "calculated",
    },
    {
      employeeId: kavya.id,
      periodMonth: "2026-12",
      targetStatus: "calculated",
    },
  ];
  if (priti) {
    appraisalPlan.push({
      employeeId: priti.id,
      periodMonth: "2026-11",
      targetStatus: "published",
      strengthFeedback: "Smooth Q4 campaign review cadence.",
    });
  }

  for (const plan of appraisalPlan) {
    const existingApp = await prisma.monthlyAppraisal.findUnique({
      where: { employeeId_periodMonth: { employeeId: plan.employeeId, periodMonth: plan.periodMonth } },
    });
    if (existingApp && ["published", "acknowledged"].includes(existingApp.status)) continue;

    await calculateEvaluation(anitaAuth, {
      employeeId: plan.employeeId,
      periodMonth: plan.periodMonth,
    });

    const created = await prisma.monthlyAppraisal.findUniqueOrThrow({
      where: { employeeId_periodMonth: { employeeId: plan.employeeId, periodMonth: plan.periodMonth } },
    });

    if (plan.strengthFeedback) {
      await prisma.appraisalFeedback.create({
        data: {
          id: newId(),
          appraisalId: created.id,
          kind: "strength",
          body: plan.strengthFeedback,
          visibleToEmployee: true,
        },
      });
    }
    if (plan.improvementFeedback) {
      await prisma.appraisalFeedback.create({
        data: {
          id: newId(),
          appraisalId: created.id,
          kind: "improvement",
          body: plan.improvementFeedback,
          visibleToEmployee: true,
        },
      });
    }

    if (plan.targetStatus === "approved") {
      await prisma.monthlyAppraisal.update({
        where: { id: created.id },
        data: {
          status: "approved",
          approvedById: anita.id,
          approveJustification: "Verified KPI breakdown",
        },
      });
    } else if (plan.targetStatus === "published") {
      await prisma.monthlyAppraisal.update({
        where: { id: created.id },
        data: {
          status: "published",
          approvedById: anita.id,
          approveJustification: "Approved and published for employee visibility",
          publishedAt: new Date(),
        },
      });
    } else if (plan.targetStatus === "acknowledged") {
      await prisma.monthlyAppraisal.update({
        where: { id: created.id },
        data: {
          status: "acknowledged",
          approvedById: anita.id,
          approveJustification: "Approved and published",
          publishedAt: istStamp("2026-12-02", "12:00"),
          acknowledgedAt: istStamp("2026-12-03", "10:00"),
          employeeComment: plan.employeeComment ?? null,
        },
      });
    }
  }

  // Sample PIP record
  const existingPip = await prisma.performanceImprovementPlan.findFirst({
    where: { employeeId: meera.id },
  });
  if (!existingPip) {
    const pip = await prisma.performanceImprovementPlan.create({
      data: {
        id: newId(),
        employeeId: meera.id,
        status: "active",
        startDate: utcDate("2026-12-01"),
        endDate: utcDate("2026-12-31"),
        employeeVisibleSummary: "30-day cadence coaching for on-time campaign submissions.",
      },
    });
    await prisma.improvementPlanReview.create({
      data: {
        id: newId(),
        planId: pip.id,
        reviewDate: utcDate("2026-12-07"),
        feedback: "Week 1 check-in completed; task estimates aligned well.",
        visibleToEmployee: true,
        authorId: anita.id,
      },
    });
  }

  // 9. Notifications for all 4 main role logins (+ Priti if present)
  const notifSpecs = [
    {
      userId: adminUser.id,
      type: "system.health",
      title: "Workflow demo dataset seeded across all 4 roles",
      link: "/command-center",
      dedupeKey: "seed:flow:admin:1",
    },
    {
      userId: anitaUser.id,
      type: "appraisal.pending",
      title: "2 monthly appraisals calculated & ready for review",
      link: "/appraisals",
      dedupeKey: "seed:flow:anita:1",
    },
    {
      userId: anitaUser.id,
      type: "leave.applied",
      title: "Kavya Nair applied for Sick Leave (pending approval)",
      link: "/leave/team",
      dedupeKey: "seed:flow:anita:2",
    },
    {
      userId: kavyaUser.id,
      type: "review.pending",
      title: "Task awaiting quality review: Implement Leave Document Preview Modal",
      link: "/reviews",
      dedupeKey: "seed:flow:kavya:1",
    },
    {
      userId: kavyaUser.id,
      type: "attendance.correction",
      title: "Attendance correction pending from Rohan Deshmukh",
      link: "/attendance/team",
      dedupeKey: "seed:flow:kavya:2",
    },
    {
      userId: rohanUser.id,
      type: "appraisal.published",
      title: "Your December 2026 appraisal is published — acknowledge now",
      link: "/my-appraisal",
      dedupeKey: "seed:flow:rohan:1",
    },
    {
      userId: rohanUser.id,
      type: "rework.requested",
      title: "Rework requested on TSK-FLOW-006 (client change)",
      link: `/tasks/${tskFlow6.id}`,
      dedupeKey: "seed:flow:rohan:2",
    },
  ];
  for (const n of notifSpecs) {
    await emitNotification(n);
  }

  console.log("Full workflow seed complete.");
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
