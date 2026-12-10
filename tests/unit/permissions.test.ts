import { describe, expect, it } from "vitest";
import { can, type AuthUser } from "@/lib/permissions/can";

const admin: AuthUser = {
  id: "u1",
  roleKey: "super_admin",
  employeeId: null,
  ledDepartmentIds: [],
};

const management: AuthUser = {
  id: "u2",
  roleKey: "management",
  employeeId: "e2",
  ledDepartmentIds: [],
};

const leader: AuthUser = {
  id: "u3",
  roleKey: "team_leader",
  employeeId: "e3",
  ledDepartmentIds: ["d1"],
};

const employee: AuthUser = {
  id: "u4",
  roleKey: "employee",
  employeeId: "e4",
  ledDepartmentIds: [],
};

describe("can()", () => {
  it("denies by default", () => {
    expect(can(employee, "department:manage")).toBe(false);
  });

  it("lets super admin manage departments", () => {
    expect(can(admin, "department:manage")).toBe(true);
  });

  it("scopes employee read to own", () => {
    expect(can(employee, "employee:read", { ownerEmployeeId: "e4" })).toBe(true);
    expect(can(employee, "employee:read", { ownerEmployeeId: "e9" })).toBe(false);
  });

  it("scopes team leader to department", () => {
    expect(can(leader, "employee:read", { departmentId: "d1", ownerEmployeeId: "e9" })).toBe(
      true,
    );
    expect(can(leader, "employee:read", { departmentId: "d2", ownerEmployeeId: "e9" })).toBe(
      false,
    );
  });

  it("lets management create employees", () => {
    expect(can(management, "employee:create")).toBe(true);
  });

  it("covers critical org actions across four roles", () => {
    const cases: Array<[AuthUser, Parameters<typeof can>[1], boolean]> = [
      [admin, "department:manage", true],
      [admin, "employee:create", true],
      [management, "department:manage", false],
      [management, "employee:create", true],
      [leader, "employee:create", false],
      [employee, "employee:create", false],
    ];
    for (const [user, action, expected] of cases) {
      expect(can(user, action), `${user.roleKey} ${action}`).toBe(expected);
    }
  });

  it("covers project and task permissions", () => {
    expect(can(admin, "project:create")).toBe(true);
    expect(can(management, "task:assign")).toBe(true);
    expect(can(leader, "task:create", { departmentId: "d1" })).toBe(true);
    expect(can(leader, "task:create", { departmentId: "d2" })).toBe(false);
    expect(can(employee, "task:propose")).toBe(true);
    expect(can(employee, "task:create")).toBe(false);
    expect(can(employee, "project:read", { isProjectMember: true })).toBe(true);
    expect(can(employee, "project:read", { isProjectMember: false })).toBe(false);
    expect(
      can(employee, "task:read", { creatorEmployeeId: "e4" }),
    ).toBe(true);
    expect(can(employee, "task:read", { isAssignee: true })).toBe(true);
    expect(
      can(employee, "task:read", { creatorEmployeeId: "e9", isAssignee: false }),
    ).toBe(false);
  });

  it("covers timer and timesheet permissions", () => {
    expect(can(employee, "timer:use", { isSelf: true })).toBe(true);
    expect(can(employee, "timesheet:write", { ownerEmployeeId: "e4" })).toBe(true);
    expect(can(employee, "timesheet:read", { ownerEmployeeId: "e9" })).toBe(false);
    expect(can(employee, "timesheet:approve")).toBe(false);
    expect(can(management, "timesheet:approve")).toBe(true);
    expect(can(leader, "timesheet:read", { departmentId: "d1" })).toBe(true);
    expect(can(leader, "timesheet:read", { departmentId: "d2" })).toBe(false);
  });

  it("scopes appraisal:read_published to owner for employee and team_leader", () => {
    expect(can(employee, "appraisal:read_published", { ownerEmployeeId: "e4" })).toBe(true);
    expect(can(employee, "appraisal:read_published", { ownerEmployeeId: "e9" })).toBe(false);
    expect(can(leader, "appraisal:read_published", { ownerEmployeeId: "e3" })).toBe(true);
    expect(can(leader, "appraisal:read_published", { ownerEmployeeId: "e4" })).toBe(false);
    expect(can(management, "appraisal:read_published", { ownerEmployeeId: "e4" })).toBe(true);
  });

  it("grants user:password_reset only to super_admin and profile:update to all roles for self", () => {
    expect(can(admin, "user:password_reset")).toBe(true);
    expect(can(management, "user:password_reset")).toBe(false);
    expect(can(leader, "user:password_reset")).toBe(false);
    expect(can(employee, "user:password_reset")).toBe(false);

    for (const u of [admin, management, leader, employee]) {
      expect(can(u, "profile:update", { isSelf: true })).toBe(true);
    }
    expect(can(employee, "profile:update", { ownerEmployeeId: "e9" })).toBe(false);
  });
});
