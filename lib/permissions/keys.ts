export type Scope = "own" | "department" | "all";
export type RoleKey = "super_admin" | "management" | "team_leader" | "employee";

export type PermissionKey =
  | "system:configure"
  | "role:manage"
  | "department:manage"
  | "designation:manage"
  | "audit:read"
  | "employee:read"
  | "employee:create"
  | "employee:update"
  | "employee:deactivate"
  | "profile:update"
  | "user:password_reset"
  | "policy:manage"
  | "notification:read"
  | "notification:manage_self"
  | "report:performance"
  | "project:read"
  | "project:create"
  | "project:update"
  | "project:archive"
  | "task:read"
  | "task:create"
  | "task:propose"
  | "task:approve_proposal"
  | "task:assign"
  | "task:update"
  | "task:cancel"
  | "task:comment"
  | "deadline_revision:request"
  | "deadline_revision:approve"
  | "estimate_revision:request"
  | "estimate_revision:approve"
  | "timer:use"
  | "timesheet:write"
  | "timesheet:submit"
  | "timesheet:read"
  | "timesheet:comment"
  | "timesheet:approve"
  | "timesheet_correction:request"
  | "timesheet_correction:approve"
  | "time_category:manage"
  | "evidence:upload"
  | "task:submit"
  | "quality:review"
  | "quality_criteria:manage"
  | "rework_cause:override"
  | "attendance:check"
  | "attendance:read"
  | "attendance_correction:request"
  | "attendance_correction:approve"
  | "leave:apply"
  | "leave:read"
  | "leave:approve"
  | "leave:cancel"
  | "leave_ledger:adjust"
  | "metrics:operational"
  | "metrics:kpi_live"
  | "kpi:configure"
  | "kpi:read_live"
  | "appraisal:calculate"
  | "appraisal:adjust"
  | "appraisal:approve"
  | "appraisal:publish"
  | "appraisal:read_published"
  | "appraisal:acknowledge";

export const PERMISSIONS: PermissionKey[] = [
  "system:configure",
  "role:manage",
  "department:manage",
  "designation:manage",
  "audit:read",
  "employee:read",
  "employee:create",
  "employee:update",
  "employee:deactivate",
  "profile:update",
  "user:password_reset",
  "policy:manage",
  "notification:read",
  "notification:manage_self",
  "report:performance",
  "project:read",
  "project:create",
  "project:update",
  "project:archive",
  "task:read",
  "task:create",
  "task:propose",
  "task:approve_proposal",
  "task:assign",
  "task:update",
  "task:cancel",
  "task:comment",
  "deadline_revision:request",
  "deadline_revision:approve",
  "estimate_revision:request",
  "estimate_revision:approve",
  "timer:use",
  "timesheet:write",
  "timesheet:submit",
  "timesheet:read",
  "timesheet:comment",
  "timesheet:approve",
  "timesheet_correction:request",
  "timesheet_correction:approve",
  "time_category:manage",
  "evidence:upload",
  "task:submit",
  "quality:review",
  "quality_criteria:manage",
  "rework_cause:override",
  "attendance:check",
  "attendance:read",
  "attendance_correction:request",
  "attendance_correction:approve",
  "leave:apply",
  "leave:read",
  "leave:approve",
  "leave:cancel",
  "leave_ledger:adjust",
  "metrics:operational",
  "metrics:kpi_live",
  "kpi:configure",
  "kpi:read_live",
  "appraisal:calculate",
  "appraisal:adjust",
  "appraisal:approve",
  "appraisal:publish",
  "appraisal:read_published",
  "appraisal:acknowledge",
];

const ALL = "all" as const;
const OWN = "own" as const;
const DEPT = "department" as const;

/** Matrix from docs/PERMISSIONS.md (Phase 1–7 subset). */
export const ROLE_MATRIX: Record<RoleKey, Partial<Record<PermissionKey, Scope>>> = {
  super_admin: {
    "system:configure": ALL,
    "role:manage": ALL,
    "department:manage": ALL,
    "designation:manage": ALL,
    "audit:read": ALL,
    "employee:read": ALL,
    "employee:create": ALL,
    "employee:update": ALL,
    "employee:deactivate": ALL,
    "profile:update": OWN,
    "user:password_reset": ALL,
    "policy:manage": ALL,
    "notification:read": OWN,
    "notification:manage_self": OWN,
    "report:performance": ALL,
    "project:read": ALL,
    "project:create": ALL,
    "project:update": ALL,
    "project:archive": ALL,
    "task:read": ALL,
    "task:create": ALL,
    "task:approve_proposal": ALL,
    "task:assign": ALL,
    "task:update": ALL,
    "task:cancel": ALL,
    "task:comment": ALL,
    "deadline_revision:request": ALL,
    "deadline_revision:approve": ALL,
    "estimate_revision:request": ALL,
    "estimate_revision:approve": ALL,
    "timer:use": OWN,
    "timesheet:write": OWN,
    "timesheet:submit": OWN,
    "timesheet:read": ALL,
    "timesheet:comment": ALL,
    "timesheet:approve": ALL,
    "timesheet_correction:request": OWN,
    "timesheet_correction:approve": ALL,
    "time_category:manage": ALL,
    "evidence:upload": OWN,
    "task:submit": OWN,
    "quality:review": ALL,
    "quality_criteria:manage": ALL,
    "rework_cause:override": ALL,
    "attendance:check": OWN,
    "attendance:read": ALL,
    "attendance_correction:request": OWN,
    "attendance_correction:approve": ALL,
    "leave:apply": OWN,
    "leave:read": ALL,
    "leave:approve": ALL,
    "leave:cancel": OWN,
    "leave_ledger:adjust": ALL,
    "metrics:operational": ALL,
    "metrics:kpi_live": ALL,
    "kpi:configure": ALL,
    "kpi:read_live": ALL,
    "appraisal:calculate": ALL,
    "appraisal:adjust": ALL,
    "appraisal:approve": ALL,
    "appraisal:publish": ALL,
    "appraisal:read_published": ALL,
    "appraisal:acknowledge": OWN,
  },
  management: {
    "audit:read": ALL,
    "employee:read": ALL,
    "employee:create": ALL,
    "employee:update": ALL,
    "employee:deactivate": ALL,
    "profile:update": OWN,
    "policy:manage": ALL,
    "notification:read": OWN,
    "notification:manage_self": OWN,
    "report:performance": ALL,
    "project:read": ALL,
    "project:create": ALL,
    "project:update": ALL,
    "project:archive": ALL,
    "task:read": ALL,
    "task:create": ALL,
    "task:approve_proposal": ALL,
    "task:assign": ALL,
    "task:update": ALL,
    "task:cancel": ALL,
    "task:comment": ALL,
    "deadline_revision:request": ALL,
    "deadline_revision:approve": ALL,
    "estimate_revision:request": ALL,
    "estimate_revision:approve": ALL,
    "timer:use": OWN,
    "timesheet:write": OWN,
    "timesheet:submit": OWN,
    "timesheet:read": ALL,
    "timesheet:comment": ALL,
    "timesheet:approve": ALL,
    "timesheet_correction:request": OWN,
    "timesheet_correction:approve": ALL,
    "time_category:manage": ALL,
    "evidence:upload": OWN,
    "task:submit": OWN,
    "quality:review": ALL,
    "quality_criteria:manage": ALL,
    "rework_cause:override": ALL,
    "attendance:check": OWN,
    "attendance:read": ALL,
    "attendance_correction:request": OWN,
    "attendance_correction:approve": ALL,
    "leave:apply": OWN,
    "leave:read": ALL,
    "leave:approve": ALL,
    "leave:cancel": OWN,
    "leave_ledger:adjust": ALL,
    "metrics:operational": ALL,
    "metrics:kpi_live": ALL,
    "kpi:configure": ALL,
    "kpi:read_live": ALL,
    "appraisal:calculate": ALL,
    "appraisal:adjust": ALL,
    "appraisal:approve": ALL,
    "appraisal:publish": ALL,
    "appraisal:read_published": ALL,
    "appraisal:acknowledge": OWN,
  },
  team_leader: {
    "employee:read": DEPT,
    "profile:update": OWN,
    "notification:read": OWN,
    "notification:manage_self": OWN,
    "report:performance": DEPT,
    "project:read": DEPT,
    "project:create": DEPT,
    "project:update": DEPT,
    "task:read": DEPT,
    "task:create": DEPT,
    "task:approve_proposal": DEPT,
    "task:assign": DEPT,
    "task:update": DEPT,
    "task:cancel": DEPT,
    "task:comment": DEPT,
    "deadline_revision:request": DEPT,
    "deadline_revision:approve": DEPT,
    "estimate_revision:request": DEPT,
    "estimate_revision:approve": DEPT,
    "timer:use": OWN,
    "timesheet:write": OWN,
    "timesheet:submit": OWN,
    "timesheet:read": DEPT,
    "timesheet:comment": DEPT,
    "timesheet_correction:request": OWN,
    "evidence:upload": OWN,
    "task:submit": OWN,
    "quality:review": DEPT,
    "attendance:check": OWN,
    "attendance:read": DEPT,
    "attendance_correction:request": OWN,
    "attendance_correction:approve": DEPT,
    "leave:apply": OWN,
    "leave:read": DEPT,
    "leave:approve": DEPT,
    "leave:cancel": OWN,
    "metrics:operational": DEPT,
    "appraisal:read_published": OWN,
    "appraisal:acknowledge": OWN,
  },
  employee: {
    "employee:read": OWN,
    "profile:update": OWN,
    "notification:read": OWN,
    "notification:manage_self": OWN,
    "project:read": OWN,
    "task:read": OWN,
    "task:propose": OWN,
    "task:update": OWN,
    "task:comment": OWN,
    "deadline_revision:request": OWN,
    "estimate_revision:request": OWN,
    "timer:use": OWN,
    "timesheet:write": OWN,
    "timesheet:submit": OWN,
    "timesheet:read": OWN,
    "timesheet_correction:request": OWN,
    "evidence:upload": OWN,
    "task:submit": OWN,
    "attendance:check": OWN,
    "attendance:read": OWN,
    "attendance_correction:request": OWN,
    "leave:apply": OWN,
    "leave:read": OWN,
    "leave:cancel": OWN,
    "appraisal:read_published": OWN,
    "appraisal:acknowledge": OWN,
  },
};
