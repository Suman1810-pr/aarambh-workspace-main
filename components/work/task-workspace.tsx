"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Pill } from "@/components/ui/pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/feedback";
import { TaskDrawer, type DrawerTask } from "@/components/work/task-drawer";
import { QuickCreateTaskSheet } from "@/components/work/quick-create-task-sheet";
import { saveTasksViewAction } from "@/app/actions/saved-views";
import { cn } from "@/lib/utils";
import { humanizeStatus, taskStatusTone } from "@/lib/format/status";
import { TASK_STATUSES } from "@/lib/work/transitions";

const BOARD_COLUMNS = TASK_STATUSES;

export type WorkspaceTask = DrawerTask & {
  assigneeNames: string;
  projectId: string | null;
};

export function TaskWorkspace({
  tasks,
  projects,
  departments,
  categories,
  savedViews,
  filters,
  canCreate,
}: {
  tasks: WorkspaceTask[];
  projects: { id: string; name: string }[];
  departments: { id: string; name: string }[];
  categories: { id: string; name: string }[];
  savedViews: { id: string; name: string; config: unknown }[];
  filters: {
    view: "table" | "board";
    mine: boolean;
    projectId?: string;
    status?: string;
    drawerId?: string;
  };
  canCreate: boolean;
}) {
  const router = useRouter();
  const [pendingOpen, setPendingOpen] = useState<WorkspaceTask | null>(null);
  const [openSeq, setOpenSeq] = useState(0);
  const urlDrawerTask = useMemo(
    () => (filters.drawerId ? (tasks.find((t) => t.id === filters.drawerId) ?? null) : null),
    [tasks, filters.drawerId],
  );
  const drawerTask = urlDrawerTask ?? (pendingOpen && pendingOpen.id !== filters.drawerId ? pendingOpen : null);
  const drawerKey = drawerTask ? `${drawerTask.id}:${openSeq}` : "none";

  const byStatus = useMemo(() => {
    const map = new Map<string, WorkspaceTask[]>();
    for (const col of BOARD_COLUMNS) map.set(col, []);
    for (const t of tasks) {
      const list = map.get(t.status) ?? [];
      list.push(t);
      map.set(t.status, list);
    }
    return map;
  }, [tasks]);

  function pushFilters(next: Partial<typeof filters>) {
    const q = new URLSearchParams();
    const view = next.view ?? filters.view;
    q.set("view", view);
    const mine = next.mine ?? filters.mine;
    if (mine) q.set("mine", "1");
    const projectId = next.projectId === "" ? undefined : (next.projectId ?? filters.projectId);
    if (projectId) q.set("projectId", projectId);
    const status = next.status === "" ? undefined : (next.status ?? filters.status);
    if (status) q.set("status", status);
    if (next.drawerId) q.set("drawer", next.drawerId);
    router.push(`/tasks?${q.toString()}`);
  }

  function openDrawer(task: WorkspaceTask) {
    setOpenSeq((n) => n + 1);
    setPendingOpen(task);
    pushFilters({ drawerId: task.id });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-12 z-[9] -mx-1 px-1 py-2 bg-[var(--bg)] border-b border-[var(--border)] flex flex-wrap items-end gap-2">
        <label className="text-xs flex flex-col gap-1">
          View
          <select
            className="h-8 rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-1)] px-2 text-sm"
            value={filters.view}
            onChange={(e) =>
              pushFilters({ view: e.target.value as "table" | "board" })
            }
            aria-label="View mode"
          >
            <option value="table">Table</option>
            <option value="board">Board</option>
          </select>
        </label>
        <label className="text-xs flex flex-col gap-1">
          Project
          <select
            className="h-8 min-w-[10rem] rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-1)] px-2 text-sm"
            value={filters.projectId ?? ""}
            onChange={(e) => pushFilters({ projectId: e.target.value })}
            aria-label="Filter by project"
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs flex flex-col gap-1">
          Status
          <select
            className="h-8 min-w-[9rem] rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-1)] px-2 text-sm"
            value={filters.status ?? ""}
            onChange={(e) => pushFilters({ status: e.target.value })}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            {BOARD_COLUMNS.map((s) => (
              <option key={s} value={s}>
                {humanizeStatus(s)}
              </option>
            ))}
          </select>
        </label>
        <Button
          type="button"
          variant={filters.mine ? "default" : "secondary"}
          size="sm"
          onClick={() => pushFilters({ mine: !filters.mine })}
        >
          Mine
        </Button>
        {savedViews.length > 0 ? (
          <label className="text-xs flex flex-col gap-1">
            Saved
            <select
              className="h-8 rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-1)] px-2 text-sm"
              defaultValue=""
              aria-label="Apply saved view"
              onChange={(e) => {
                const view = savedViews.find((v) => v.id === e.target.value);
                if (!view) return;
                const cfg = view.config as {
                  view?: "table" | "board";
                  mine?: boolean;
                  projectId?: string;
                  status?: string;
                };
                const q = new URLSearchParams();
                q.set("view", cfg.view ?? "table");
                if (cfg.mine) q.set("mine", "1");
                if (cfg.projectId) q.set("projectId", cfg.projectId);
                if (cfg.status) q.set("status", cfg.status);
                router.push(`/tasks?${q.toString()}`);
              }}
            >
              <option value="">Saved views…</option>
              {savedViews.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <form action={saveTasksViewAction} className="flex items-end gap-1">
          <input type="hidden" name="view" value={filters.view} />
          <input type="hidden" name="mine" value={filters.mine ? "1" : "0"} />
          <input type="hidden" name="projectId" value={filters.projectId ?? ""} />
          <input type="hidden" name="status" value={filters.status ?? ""} />
          <Input name="name" placeholder="Save as…" className="h-8 w-28" aria-label="Saved view name" />
          <Button type="submit" variant="secondary" size="sm">
            Save
          </Button>
        </form>
      </div>

      {canCreate && departments[0] && categories[0] ? (
        <div className="flex justify-end">
          <QuickCreateTaskSheet
            view={filters.view}
            departmentId={departments[0].id}
            categoryId={categories[0].id}
            projectId={filters.projectId}
          />
        </div>
      ) : null}

      {tasks.length === 0 ? (
        <EmptyState
          title="No tasks"
          description="Create or propose a task to get started."
          action={canCreate ? { href: "/tasks/new", label: "New task" } : undefined}
        />
      ) : filters.view === "board" ? (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {BOARD_COLUMNS.filter((c) => (byStatus.get(c) ?? []).length > 0 || !filters.status).map(
            (col) => (
              <div
                key={col}
                className="w-64 shrink-0 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface-1)] shadow-[var(--shadow-1)]"
              >
                <div className="px-3 py-2 border-b border-[var(--border)] text-xs font-medium text-[var(--text-muted)] flex justify-between gap-2">
                  <span>{humanizeStatus(col)}</span>
                  <span className="font-mono tabular-nums">
                    {(byStatus.get(col) ?? []).length}
                  </span>
                </div>
                <div className="p-2 flex flex-col gap-2 min-h-[4rem]">
                  {(byStatus.get(col) ?? []).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => openDrawer(t)}
                      className={cn(
                        "text-left rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-2)] p-2 hover:border-[var(--border-strong)]",
                      )}
                    >
                      <div className="font-mono text-[10px] text-[var(--text-muted)]">{t.code}</div>
                      <div className="text-sm font-medium">{t.title}</div>
                      <div className="text-[11px] text-[var(--text-subtle)] truncate">
                        {t.assigneeNames || "Unassigned"}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ),
          )}
        </div>
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Code</TH>
              <TH>Title</TH>
              <TH>Status</TH>
              <TH>Priority</TH>
              <TH>Assignees</TH>
            </TR>
          </THead>
          <TBody>
            {tasks.map((t) => (
              <TR key={t.id}>
                <TD className="font-mono text-xs">{t.code}</TD>
                <TD>
                  <button
                    type="button"
                    className="font-medium text-left text-[var(--accent-text)]"
                    onClick={() => openDrawer(t)}
                  >
                    {t.title}
                  </button>
                  <div>
                    <Link href={`/tasks/${t.id}`} className="text-[11px] text-[var(--text-muted)]">
                      Full page
                    </Link>
                  </div>
                </TD>
                <TD>
                  <Pill tone={taskStatusTone(t.status)}>{humanizeStatus(t.status)}</Pill>
                </TD>
                <TD>{t.priority}</TD>
                <TD className="text-xs">{t.assigneeNames || "—"}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}

      <TaskDrawerHost
        key={drawerKey}
        task={drawerTask}
        onClose={() => {
          setPendingOpen(null);
          pushFilters({ drawerId: undefined });
        }}
      />
    </div>
  );
}

function TaskDrawerHost({
  task,
  onClose,
}: {
  task: DrawerTask | null;
  onClose: () => void;
}) {
  const [closed, setClosed] = useState(false);
  return (
    <TaskDrawer
      task={task}
      open={Boolean(task) && !closed}
      onClose={() => {
        setClosed(true);
        onClose();
      }}
    />
  );
}
