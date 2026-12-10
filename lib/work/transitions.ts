export const PROJECT_STATUSES = [
  "planning",
  "active",
  "on_hold",
  "completed",
  "cancelled",
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const TASK_STATUSES = [
  "new",
  "pending_approval",
  "assigned",
  "in_progress",
  "on_hold",
  "submitted_for_review",
  "approved",
  "rework_required",
  "cancelled",
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

const PROJECT_TRANSITIONS: Record<ProjectStatus, ProjectStatus[]> = {
  planning: ["active", "cancelled"],
  active: ["on_hold", "completed", "cancelled"],
  on_hold: ["active", "cancelled"],
  completed: [],
  cancelled: [],
};

const TASK_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  new: ["assigned", "cancelled"],
  pending_approval: ["assigned", "cancelled"],
  assigned: ["in_progress", "on_hold", "cancelled"],
  in_progress: ["on_hold", "submitted_for_review", "cancelled"],
  on_hold: ["assigned", "in_progress", "cancelled"],
  submitted_for_review: ["approved", "rework_required"],
  rework_required: ["in_progress", "submitted_for_review", "cancelled"],
  approved: [],
  cancelled: [],
};

export function canTransitionProject(from: string, to: string): boolean {
  const allowed = PROJECT_TRANSITIONS[from as ProjectStatus];
  return Boolean(allowed?.includes(to as ProjectStatus));
}

export function canTransitionTask(from: string, to: string): boolean {
  const allowed = TASK_TRANSITIONS[from as TaskStatus];
  return Boolean(allowed?.includes(to as TaskStatus));
}

export function isTerminalTaskStatus(status: string): boolean {
  return status === "approved" || status === "cancelled";
}

/** All task review transitions are implemented as of Phase 5. */
export function isDeferredTaskTransition(to: string): boolean {
  void to;
  return false;
}

export const TIMESHEET_STATUSES = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "correction_requested",
] as const;
export type TimesheetStatus = (typeof TIMESHEET_STATUSES)[number];

const TIMESHEET_TRANSITIONS: Record<TimesheetStatus, TimesheetStatus[]> = {
  draft: ["submitted"],
  submitted: ["approved", "rejected", "correction_requested"],
  rejected: ["submitted"],
  correction_requested: ["submitted"],
  // Approved sheets reopen only via correction request (entries stay versioned).
  approved: ["correction_requested"],
};

export function canTransitionTimesheet(from: string, to: string): boolean {
  const allowed = TIMESHEET_TRANSITIONS[from as TimesheetStatus];
  return Boolean(allowed?.includes(to as TimesheetStatus));
}
