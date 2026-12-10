import type { PermissionKey, RoleKey, Scope } from "@/lib/permissions/keys";
import { ROLE_MATRIX } from "@/lib/permissions/keys";

export type AuthUser = {
  id: string;
  roleKey: RoleKey;
  employeeId: string | null;
  /** Department IDs this user currently leads. */
  ledDepartmentIds: string[];
  mustChangePassword?: boolean;
  /** Display name for the shell (employee name or email). */
  displayName?: string;
  /** Human role label for the shell. */
  roleName?: string;
};

export type ResourceRef = {
  ownerEmployeeId?: string | null;
  departmentId?: string | null;
  /** When true, the resource is the caller's own (e.g. profile). */
  isSelf?: boolean;
  /** Project membership for employee-scoped project:read. */
  isProjectMember?: boolean;
  /** Task creator employee id. */
  creatorEmployeeId?: string | null;
  /** Current user is an active assignee on the task. */
  isAssignee?: boolean;
};

function scopeAllows(scope: Scope, user: AuthUser, resource?: ResourceRef): boolean {
  if (scope === "all") return true;
  if (!resource) return scope === "own" || scope === "department";
  if (scope === "own") {
    if (resource.isSelf) return true;
    if (resource.isProjectMember) return true;
    if (resource.isAssignee) return true;
    if (
      user.employeeId &&
      resource.creatorEmployeeId &&
      resource.creatorEmployeeId === user.employeeId
    ) {
      return true;
    }
    return Boolean(user.employeeId && resource.ownerEmployeeId === user.employeeId);
  }
  if (scope === "department") {
    if (user.employeeId && resource.ownerEmployeeId === user.employeeId) return true;
    if (user.employeeId && resource.creatorEmployeeId === user.employeeId) return true;
    if (resource.isAssignee) return true;
    return Boolean(
      resource.departmentId && user.ledDepartmentIds.includes(resource.departmentId),
    );
  }
  return false;
}

/**
 * Deny by default. Returns whether the role holds the permission and the
 * resource falls inside the granted scope. Guards (no self-approval, etc.)
 * are applied by callers on top of this.
 */
export function can(
  user: AuthUser,
  action: PermissionKey,
  resource?: ResourceRef,
): boolean {
  const scope = ROLE_MATRIX[user.roleKey]?.[action];
  if (!scope) return false;
  return scopeAllows(scope, user, resource);
}

export function requiredScope(role: RoleKey, action: PermissionKey): Scope | null {
  return ROLE_MATRIX[role]?.[action] ?? null;
}
