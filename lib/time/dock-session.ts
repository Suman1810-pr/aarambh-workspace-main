import type { TimerDockSession } from "@/components/ui/timer-dock";

export function toDockSession(session: {
  id: string;
  status: string;
  taskId: string | null;
  task: { title: string } | null;
  segments: { startedAt: Date; endedAt: Date | null }[];
}): TimerDockSession {
  let closedMs = 0;
  let openStartedAt: string | null = null;
  for (const s of session.segments) {
    if (s.endedAt) {
      closedMs += Math.max(0, s.endedAt.getTime() - s.startedAt.getTime());
    } else {
      openStartedAt = s.startedAt.toISOString();
    }
  }
  return {
    id: session.id,
    status: session.status,
    taskId: session.taskId,
    taskTitle: session.task?.title ?? "Timer",
    closedMs,
    openStartedAt,
  };
}
