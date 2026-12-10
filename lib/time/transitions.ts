import { TIMER_STATUSES, type TimerStatus } from "@/lib/time/segments";

const ALLOWED: Record<TimerStatus, TimerStatus[]> = {
  running: ["paused", "stopped", "auto_stopped"],
  paused: ["running", "stopped", "auto_stopped"],
  auto_stopped: ["stopped"],
  stopped: [],
};

export function canTransitionTimer(from: string, to: string): boolean {
  const list = ALLOWED[from as TimerStatus];
  if (!list) return false;
  return list.includes(to as TimerStatus);
}

export function isOpenTimerStatus(status: string): boolean {
  return status === TIMER_STATUSES.running || status === TIMER_STATUSES.paused;
}
