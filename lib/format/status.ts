import type { TaskStatus, TimesheetStatus, ProjectStatus } from "@/lib/work/transitions";

const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  new: "New",
  pending_approval: "Pending approval",
  assigned: "Assigned",
  in_progress: "In progress",
  on_hold: "On hold",
  submitted_for_review: "In review",
  approved: "Approved",
  rework_required: "Rework required",
  cancelled: "Cancelled",
};

const TIMESHEET_STATUS_LABELS: Record<TimesheetStatus, string> = {
  draft: "Draft",
  submitted: "Submitted",
  approved: "Approved",
  rejected: "Rejected",
  correction_requested: "Correction requested",
};

const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planning: "Planning",
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
  cancelled: "Cancelled",
};

export type StatusTone = "default" | "success" | "warning" | "danger" | "info" | "accent";

export function humanizeStatus(raw: string): string {
  if (!raw) return "—";
  if (raw in TASK_STATUS_LABELS) return TASK_STATUS_LABELS[raw as TaskStatus];
  if (raw in TIMESHEET_STATUS_LABELS) return TIMESHEET_STATUS_LABELS[raw as TimesheetStatus];
  if (raw in PROJECT_STATUS_LABELS) return PROJECT_STATUS_LABELS[raw as ProjectStatus];
  return raw
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function taskStatusTone(status: string): StatusTone {
  switch (status) {
    case "approved":
    case "completed":
      return "success";
    case "in_progress":
    case "assigned":
    case "active":
      return "info";
    case "submitted_for_review":
    case "pending_approval":
      return "accent";
    case "on_hold":
    case "rework_required":
    case "correction_requested":
      return "warning";
    case "cancelled":
    case "rejected":
      return "danger";
    default:
      return "default";
  }
}

export function timesheetStatusTone(status: string): StatusTone {
  switch (status) {
    case "approved":
      return "success";
    case "submitted":
      return "accent";
    case "rejected":
      return "danger";
    case "correction_requested":
      return "warning";
    default:
      return "default";
  }
}
