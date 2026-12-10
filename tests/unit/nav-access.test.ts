import { describe, expect, it } from "vitest";
import { existingRoutesForPalette, visibleNav } from "@/lib/nav";
import type { AuthUser } from "@/lib/permissions/can";

const superAdmin: AuthUser = {
  id: "u-sa",
  roleKey: "super_admin",
  employeeId: null,
  ledDepartmentIds: [],
};

const management: AuthUser = {
  id: "u-mg",
  roleKey: "management",
  employeeId: "e-mg",
  ledDepartmentIds: [],
};

const leader: AuthUser = {
  id: "u-tl",
  roleKey: "team_leader",
  employeeId: "e-tl",
  ledDepartmentIds: ["d-1"],
};

const employee: AuthUser = {
  id: "u-em",
  roleKey: "employee",
  employeeId: "e-em",
  ledDepartmentIds: [],
};

function navHrefs(user: AuthUser): string[] {
  return visibleNav(user).flatMap((g) => g.items.map((i) => i.href ?? ""));
}

function paletteHrefs(user: AuthUser): string[] {
  return existingRoutesForPalette(user).map((i) => i.href);
}

describe("route & nav access across roles", () => {
  it("hides employee-profile-only routes for super_admin without employeeId and shows admin routes", () => {
    const nav = navHrefs(superAdmin);
    expect(nav).toContain("/dashboard");
    expect(nav).toContain("/tasks");
    expect(nav).toContain("/projects");
    expect(nav).toContain("/employees");
    expect(nav).toContain("/departments");
    expect(nav).toContain("/settings");
    expect(nav).toContain("/design-system");
    expect(nav).not.toContain("/my-day");
    expect(nav).not.toContain("/my-appraisal");
    expect(nav).not.toContain("/timesheets");
    expect(nav).not.toContain("/attendance");
    expect(nav).not.toContain("/leave");

    const pal = paletteHrefs(superAdmin);
    expect(pal).toContain("/settings/users");
    expect(pal).toContain("/settings/password");
    expect(pal).toContain("/tasks/new");
    expect(pal).toContain("/leave/team");
  });

  it("excludes super_admin-only user password reset from management, team_leader, and employee", () => {
    for (const u of [management, leader, employee]) {
      const pal = paletteHrefs(u);
      expect(pal).not.toContain("/settings/users");
      expect(pal).toContain("/settings/password");
    }
  });

  it("restricts design-system, command-center, appraisals targets, and propose task by role", () => {
    expect(navHrefs(employee)).not.toContain("/design-system");
    expect(navHrefs(leader)).not.toContain("/design-system");
    expect(navHrefs(management)).toContain("/design-system");

    expect(navHrefs(employee)).not.toContain("/command-center");
    expect(navHrefs(leader)).toContain("/command-center");

    expect(paletteHrefs(employee)).toContain("/tasks/propose");
    expect(paletteHrefs(employee)).not.toContain("/tasks/new");
    expect(paletteHrefs(employee)).not.toContain("/appraisals/targets");
    expect(paletteHrefs(management)).toContain("/appraisals/targets");
  });
});
