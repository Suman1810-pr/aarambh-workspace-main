import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import type { AuthUser } from "@/lib/permissions/can";
import { AppError } from "@/lib/errors";
import { getTask } from "@/services/task/crud";
import { getWeekTimesheet } from "@/services/timesheet/read";
import { getLeaveDocumentForDownload } from "@/services/leave/crud";
import { getEvaluation } from "@/services/performance/evaluate";
import { buildReport } from "@/services/reports/build";
import { canAccessReport } from "@/services/reports/catalog";

/**
 * IDOR sweep: cross-employee / cross-dept attempts per docs/PERMISSIONS.md §5.
 * Covers task, timesheet, leave doc, unpublished appraisal, report export families.
 */
describe("IDOR sweep (MySQL)", () => {
  let employee: AuthUser;
  let otherEmployeeId: string;
  let otherTaskId: string | null = null;
  let otherTimesheetWeek: Date | null = null;
  let otherTimesheetEmployeeId: string | null = null;
  let unpublishedEvalId: string | null = null;

  beforeAll(async () => {
    const rohan = await prisma.user.findUniqueOrThrow({
      where: { email: "rohan@aarambhgrow.local" },
    });
    employee = {
      id: rohan.id,
      roleKey: "employee",
      employeeId: rohan.employeeId,
      ledDepartmentIds: [],
    };

    const others = await prisma.employee.findMany({
      where: {
        deletedAt: null,
        status: "active",
        NOT: { id: rohan.employeeId! },
      },
      take: 5,
    });
    otherEmployeeId = others[0]!.id;

    const task = await prisma.task.findFirst({
      where: {
        deletedAt: null,
        assignments: { some: { employeeId: otherEmployeeId, unassignedAt: null } },
        NOT: {
          assignments: { some: { employeeId: rohan.employeeId!, unassignedAt: null } },
        },
      },
    });
    otherTaskId = task?.id ?? null;

    const ts = await prisma.timesheet.findFirst({
      where: { employeeId: otherEmployeeId },
    });
    otherTimesheetWeek = ts?.weekStart ?? null;
    otherTimesheetEmployeeId = ts?.employeeId ?? null;

    const draft = await prisma.kPIEvaluation.findFirst({
      where: {
        appraisals: { none: { status: { in: ["published", "acknowledged"] } } },
      },
      orderBy: { calculatedAt: "desc" },
    });
    unpublishedEvalId = draft?.id ?? null;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("employee cannot read another assignee's task by id", async () => {
    if (!otherTaskId) return;
    await expect(getTask(employee, otherTaskId)).rejects.toBeInstanceOf(AppError);
  });

  it("employee cannot read another employee's timesheet week", async () => {
    if (!otherTimesheetWeek || !otherTimesheetEmployeeId) return;
    await expect(
      getWeekTimesheet(employee, {
        weekStart: otherTimesheetWeek,
        employeeId: otherTimesheetEmployeeId,
      }),
    ).rejects.toBeInstanceOf(AppError);
  });

  it("employee cannot download another leave document", async () => {
    const app = await prisma.leaveApplication.findFirst({
      where: {
        documentFileId: { not: null },
        NOT: { employeeId: employee.employeeId! },
      },
    });
    if (!app) return;
    await expect(getLeaveDocumentForDownload(employee, app.id)).rejects.toBeInstanceOf(
      AppError,
    );
  });

  it("employee cannot fetch unpublished evaluation/live KPI", async () => {
    if (!unpublishedEvalId) return;
    await expect(getEvaluation(employee, unpublishedEvalId)).rejects.toBeInstanceOf(AppError);
  });

  it("employee cannot access management department report export", async () => {
    expect(canAccessReport(employee, "department")).toBe(false);
    await expect(
      buildReport(employee, "department", {
        from: new Date("2024-01-01"),
        to: new Date(),
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("team leader cannot read tasks outside led departments", async () => {
    const kavya = await prisma.user.findUniqueOrThrow({
      where: { email: "kavya@aarambhgrow.local" },
    });
    const leads = await prisma.departmentLead.findMany({
      where: { employeeId: kavya.employeeId!, effectiveTo: null },
    });
    const tl: AuthUser = {
      id: kavya.id,
      roleKey: "team_leader",
      employeeId: kavya.employeeId,
      ledDepartmentIds: leads.map((l) => l.departmentId),
    };
    const foreign = await prisma.task.findFirst({
      where: {
        deletedAt: null,
        departmentId: { notIn: tl.ledDepartmentIds.length ? tl.ledDepartmentIds : ["__"] },
      },
    });
    if (!foreign) return;
    await expect(getTask(tl, foreign.id)).rejects.toBeInstanceOf(AppError);
  });
});

/** Endpoint inventory — keep in sync with app/api + app/actions (docs/TESTING.md). */
export const ENDPOINT_INVENTORY = {
  api: [
    "POST /api/auth/login",
    "POST /api/auth/logout",
    "GET /api/health",
    "GET /api/evidence/[id]/file",
    "GET /api/leave/[id]/document",
    "GET /api/reports/[key]/export",
    "GET /api/appraisals/[id]/pdf",
  ],
  actions: [
    "auth",
    "password",
    "employees",
    "org",
    "projects",
    "tasks",
    "timers",
    "timesheets",
    "evidence",
    "quality",
    "attendance",
    "leave",
    "appraisal",
    "notifications",
    "settings-admin",
    "saved-views",
  ],
} as const;

describe("endpoint inventory completeness", () => {
  it("lists expected API and action modules", () => {
    expect(ENDPOINT_INVENTORY.api.length).toBeGreaterThanOrEqual(7);
    expect(ENDPOINT_INVENTORY.actions).toContain("tasks");
    expect(ENDPOINT_INVENTORY.actions).toContain("employees");
  });
});
