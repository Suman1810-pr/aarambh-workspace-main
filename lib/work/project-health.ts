export type ProjectHealth = "on_track" | "at_risk" | "off_track";

export type TaskHealthInput = {
  status: string;
  currentDeadline: Date | null;
  deletedAt?: Date | null;
};

const TERMINAL = new Set(["cancelled", "approved"]);

/** Phase 2 health from task deadlines/status (not timesheet rollups). */
export function computeProjectHealth(
  tasks: TaskHealthInput[],
  now = new Date(),
): { health: ProjectHealth; open: number; overdue: number; cancelled: number; total: number } {
  const active = tasks.filter((t) => !t.deletedAt);
  const total = active.length;
  const cancelled = active.filter((t) => t.status === "cancelled").length;
  const open = active.filter((t) => !TERMINAL.has(t.status)).length;
  const overdue = active.filter(
    (t) =>
      !TERMINAL.has(t.status) &&
      t.currentDeadline != null &&
      t.currentDeadline.getTime() < now.getTime(),
  ).length;

  if (total === 0) {
    return { health: "on_track", open, overdue, cancelled, total };
  }

  const overdueRatio = overdue / Math.max(open, 1);
  const cancelRatio = cancelled / total;

  let health: ProjectHealth = "on_track";
  if (overdueRatio >= 0.4 || cancelRatio >= 0.35 || overdue >= 3) {
    health = "off_track";
  } else if (overdueRatio >= 0.15 || overdue >= 1 || cancelRatio >= 0.2) {
    health = "at_risk";
  }

  return { health, open, overdue, cancelled, total };
}

export function healthTone(health: ProjectHealth): "success" | "warning" | "danger" {
  if (health === "on_track") return "success";
  if (health === "at_risk") return "warning";
  return "danger";
}

export function healthLabel(health: ProjectHealth): string {
  if (health === "on_track") return "On track";
  if (health === "at_risk") return "At risk";
  return "Off track";
}
