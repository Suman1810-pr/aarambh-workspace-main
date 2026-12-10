"use client";

import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  pauseTimerAction,
  resumeTimerAction,
  stopTimerAction,
  switchTimerAction,
} from "@/app/actions/timers";
import { formatElapsed } from "@/lib/time/segments";

export type TimerDockSession = {
  id: string;
  status: string;
  taskTitle: string;
  taskId: string | null;
  /** Sum of closed segments + open segment start (ISO). */
  closedMs: number;
  openStartedAt: string | null;
  hasExceptionGrant?: boolean;
};

export type TimerDockSwitchTask = { id: string; title: string };

/** Design-system demo placeholder. */
export function TimerDock({
  className,
  demo = false,
  session,
  switchTasks = [],
}: {
  className?: string;
  demo?: boolean;
  session?: TimerDockSession | null;
  switchTasks?: TimerDockSwitchTask[];
}) {
  if (demo) {
    return (
      <div
        className={cn(
          "fixed z-40 bottom-20 md:bottom-4 right-4 flex items-center gap-3 rounded-full border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 shadow-sm",
          className,
        )}
        aria-label="Timer dock placeholder"
      >
        <div className="min-w-0">
          <div className="text-xs text-[var(--text-muted)] truncate max-w-[10rem]">
            Sample task
          </div>
          <div className="font-mono text-sm tabular-nums">00:12:34</div>
        </div>
        <Button type="button" variant="secondary" size="sm" disabled>
          Pause
        </Button>
        <Button type="button" variant="danger" size="sm" disabled>
          Stop
        </Button>
      </div>
    );
  }

  if (!session) return null;

  return (
    <LiveTimerDock
      className={className}
      session={session}
      switchTasks={switchTasks.filter((t) => t.id !== session.taskId)}
    />
  );
}

function LiveTimerDock({
  className,
  session,
  switchTasks,
}: {
  className?: string;
  session: TimerDockSession;
  switchTasks: TimerDockSwitchTask[];
}) {
  // null until mount so SSR and the first client paint share closedMs only
  // (avoids hydration mismatch from Date.now() ticking between render passes).
  const [now, setNow] = useState<number | null>(null);
  const [stopping, setStopping] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (session.status !== "running") return;
    const init = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(init);
      clearInterval(t);
    };
  }, [session.status]);

  const elapsedMs = useMemo(() => {
    let ms = session.closedMs;
    if (session.status === "running" && session.openStartedAt && now != null) {
      ms += Math.max(0, now - new Date(session.openStartedAt).getTime());
    }
    return ms;
  }, [session, now]);

  return (
    <div
      className={cn(
        "anim-slide-up fixed z-[var(--z-dock)] bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] right-3 left-3 md:left-auto md:right-4 md:bottom-4",
        "flex flex-col gap-2 border border-[var(--border)] bg-[var(--surface-1)] shadow-[var(--shadow-2)]",
        "rounded-md px-3 py-2 max-w-[min(100vw-1.5rem,24rem)] md:ml-auto transition-[box-shadow,border-color] duration-[var(--dur-fast)]",
        className,
      )}
      aria-label="Timer dock"
    >
      <div className="flex flex-wrap items-center gap-2 md:gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-xs text-[var(--text-muted)] truncate">
            {session.taskTitle}
          </div>
          <div className="font-mono text-sm tabular-nums" suppressHydrationWarning>
            {formatElapsed(elapsedMs)}
            {session.status === "paused" ? " · paused" : ""}
          </div>
        </div>
        {session.status === "running" ? (
          <form action={pauseTimerAction}>
            <input type="hidden" name="sessionId" value={session.id} />
            <Button type="submit" variant="secondary" size="sm">
              Pause
            </Button>
          </form>
        ) : (
          <form action={resumeTimerAction}>
            <input type="hidden" name="sessionId" value={session.id} />
            <Button type="submit" variant="secondary" size="sm">
              Resume
            </Button>
          </form>
        )}
        {switchTasks.length > 0 ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setSwitching((v) => !v);
              setStopping(false);
            }}
          >
            Switch
          </Button>
        ) : null}
        <Button
          type="button"
          variant="danger"
          size="sm"
          onClick={() => {
            setStopping((v) => !v);
            setSwitching(false);
          }}
        >
          Stop
        </Button>
      </div>
      {stopping ? (
        <form action={stopTimerAction} className="flex gap-2 items-center px-1 pb-1">
          <input type="hidden" name="sessionId" value={session.id} />
          {session.taskId ? (
            <input type="hidden" name="taskId" value={session.taskId} />
          ) : null}
          <Input
            name="description"
            required
            placeholder="What did you work on?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="flex-1 text-sm"
          />
          <Button type="submit" size="sm">
            Confirm
          </Button>
        </form>
      ) : null}
      {switching ? (
        <form action={switchTimerAction} className="flex flex-col gap-2 px-1 pb-1">
          <Input
            name="description"
            required
            placeholder="Close note for current task"
            className="text-sm"
          />
          <select
            name="toTaskId"
            required
            className="h-9 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-0)] px-2 text-sm"
            defaultValue=""
          >
            <option value="" disabled>
              Switch to task…
            </option>
            {switchTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
          <Button type="submit" size="sm">
            Switch task
          </Button>
        </form>
      ) : null}
    </div>
  );
}
