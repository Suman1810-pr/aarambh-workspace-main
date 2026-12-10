import { describe, expect, it } from "vitest";
import { can, type AuthUser } from "@/lib/permissions/can";
import {
  PERMISSIONS,
  ROLE_MATRIX,
  type PermissionKey,
  type RoleKey,
} from "@/lib/permissions/keys";

const ROLES: RoleKey[] = ["super_admin", "management", "team_leader", "employee"];

function userFor(role: RoleKey): AuthUser {
  return {
    id: `u-${role}`,
    roleKey: role,
    employeeId: role === "super_admin" ? null : `e-${role}`,
    ledDepartmentIds: role === "team_leader" ? ["dept-led"] : [],
  };
}

describe("generated ROLE_MATRIX × PERMISSIONS", () => {
  for (const role of ROLES) {
    for (const perm of PERMISSIONS) {
      it(`${role} · ${perm}`, () => {
        const u = userFor(role);
        const scope = ROLE_MATRIX[role][perm as PermissionKey];
        const allowed = Boolean(scope);
        // No resource: own/department scopes still return true for "has permission"
        expect(can(u, perm as PermissionKey)).toBe(allowed);

        if (scope === "department" && role === "team_leader") {
          expect(can(u, perm as PermissionKey, { departmentId: "dept-led" })).toBe(true);
          expect(can(u, perm as PermissionKey, { departmentId: "other" })).toBe(false);
        }
        if (scope === "own") {
          expect(
            can(u, perm as PermissionKey, {
              ownerEmployeeId: u.employeeId,
              isSelf: true,
            }),
          ).toBe(true);
          if (u.employeeId) {
            expect(
              can(u, perm as PermissionKey, { ownerEmployeeId: "someone-else" }),
            ).toBe(false);
          }
        }
      });
    }
  }

  it("every ROLE_MATRIX key is in PERMISSIONS", () => {
    const set = new Set(PERMISSIONS);
    for (const role of ROLES) {
      for (const key of Object.keys(ROLE_MATRIX[role])) {
        expect(set.has(key as PermissionKey), key).toBe(true);
      }
    }
  });
});
