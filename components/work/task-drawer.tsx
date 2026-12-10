"use client";

import Link from "next/link";
import { Sheet } from "@/components/ui/sheet";
import { Pill } from "@/components/ui/pill";
import { Tabs } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/feedback";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";

export type DrawerTimeEntry = {
  id: string;
  workDate: string;
  source: string;
  description: string | null;
  durationHours: string;
  sheetStatus: string;
  categoryName: string;
  employeeName: string;
};

export type DrawerTask = {
  id: string;
  code: string;
  title: string;
  status: string;
  priority: string;
  description: string | null;
  subtasks: { id: string; title: string; isDone: boolean }[];
  activities: { id: string; type: string; createdAt: string; actorName: string }[];
  estimateHours?: string | null;
  actualHours?: string | null;
  timeEntries?: DrawerTimeEntry[];
};

function formatHours(value: string | null | undefined) {
  if (value == null || value === "") return "—";
  const n = Number(value);
  if (Number.isNaN(n)) return value;
  return `${n.toFixed(2)} h`;
}

function TimeTab({ task }: { task: DrawerTask }) {
  const entries = task.timeEntries ?? [];
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">Logged</div>
          <div className="font-mono text-sm tabular-nums mt-0.5">
            {formatHours(task.actualHours ?? "0")}
          </div>
          <div className="text-[10px] text-[var(--text-muted)] mt-0.5">Submitted / approved</div>
        </div>
        <div className="rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">Estimate</div>
          <div className="font-mono text-sm tabular-nums mt-0.5">
            {formatHours(task.estimateHours)}
          </div>
        </div>
      </div>

      {entries.length === 0 ? (
        <EmptyState
          title="No time entries yet"
          description="Start the timer from the full task page or My Day. Draft and submitted hours appear here."
          action={{ href: `/tasks/${task.id}`, label: "Open task" }}
        />
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <THead>
              <TR>
                <TH>Date</TH>
                <TH>Source</TH>
                <TH>Note</TH>
                <TH className="text-right">Hours</TH>
              </TR>
            </THead>
            <TBody>
              {entries.map((e) => (
                <TR key={e.id}>
                  <TD className="font-mono text-xs whitespace-nowrap">{e.workDate}</TD>
                  <TD className="text-xs">
                    <span className="capitalize">{e.source.replace(/_/g, " ")}</span>
                    {e.sheetStatus !== "approved" ? (
                      <span className="ml-1 text-[var(--text-muted)]">({e.sheetStatus})</span>
                    ) : null}
                  </TD>
                  <TD className="text-xs text-[var(--text-muted)] max-w-[12rem] truncate">
                    {e.description || e.categoryName}
                  </TD>
                  <TD className="text-right font-mono text-xs tabular-nums">
                    {Number(e.durationHours).toFixed(2)}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      )}

      <Link href="/timesheets" className="text-xs text-[var(--accent-text)]">
        Open timesheets
      </Link>
    </div>
  );
}

export function TaskDrawer({
  task,
  open,
  onClose,
}: {
  task: DrawerTask | null;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title={task?.title ?? "Task"}>
      {!task ? (
        <div className="p-4">
          <EmptyState title="Select a task" description="Pick a row or card to open the drawer." />
        </div>
      ) : (
        <div className="flex flex-col gap-3 p-4 max-h-[calc(100vh-4rem)] overflow-y-auto">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-xs text-[var(--text-muted)]">{task.code}</span>
            <Pill>{task.status}</Pill>
            <Pill tone="info">{task.priority}</Pill>
            <Link href={`/tasks/${task.id}`} className="text-xs text-[var(--accent-text)] ml-auto">
              Open full page
            </Link>
          </div>
          <Tabs
            defaultValue="overview"
            items={[
              {
                value: "overview",
                label: "Overview",
                content: (
                  <p className="text-sm text-[var(--text-muted)] whitespace-pre-wrap">
                    {task.description || "No description."}
                  </p>
                ),
              },
              {
                value: "subtasks",
                label: "Subtasks",
                content:
                  task.subtasks.length === 0 ? (
                    <EmptyState
                      title="No subtasks"
                      description="Add subtasks on the full task page."
                    />
                  ) : (
                    <ul className="space-y-1 text-sm">
                      {task.subtasks.map((s) => (
                        <li key={s.id} className="flex gap-2">
                          <span aria-hidden>{s.isDone ? "✓" : "○"}</span>
                          <span className={s.isDone ? "line-through text-[var(--text-muted)]" : ""}>
                            {s.title}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ),
              },
              {
                value: "time",
                label: "Time",
                content: <TimeTab task={task} />,
              },
              {
                value: "reviews",
                label: "Reviews",
                content: (
                  <EmptyState
                    title="Reviews coming soon"
                    description="Quality review history will land here."
                  />
                ),
              },
              {
                value: "activity",
                label: "Activity",
                content:
                  task.activities.length === 0 ? (
                    <EmptyState title="No activity" />
                  ) : (
                    <ul className="space-y-2 text-sm">
                      {task.activities.map((a) => (
                        <li key={a.id}>
                          <span className="font-medium">{a.actorName}</span> ·{" "}
                          {a.type.replace(/_/g, " ")}
                          <div className="text-xs text-[var(--text-muted)]">{a.createdAt}</div>
                        </li>
                      ))}
                    </ul>
                  ),
              },
            ]}
          />
        </div>
      )}
    </Sheet>
  );
}
