import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { listTasks, listCategories, getTask } from "@/services/task/crud";
import { listProjects } from "@/services/project/crud";
import { listDepartments } from "@/services/org/department";
import { listTaskSavedViews } from "@/services/saved-view/crud";
import { Button } from "@/components/ui/button";
import { DeniedState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";
import { TaskWorkspace } from "@/components/work/task-workspace";
import { listTimesheetEntriesForTask } from "@/services/timesheet/read";
import type { DrawerTimeEntry } from "@/components/work/task-drawer";

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{
    mine?: string;
    projectId?: string;
    status?: string;
    view?: string;
    drawer?: string;
  }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "task:read")) {
    return <DeniedState description="You do not have permission to view tasks." />;
  }

  const sp = await searchParams;
  const view = sp.view === "board" ? "board" : "table";
  const mine = sp.mine === "1";
  const projectId = sp.projectId || undefined;
  const status = sp.status || undefined;

  const [tasks, projects, departments, categories, savedViews, drawerRaw] =
    await Promise.all([
      listTasks(user, { mine, projectId, status }),
      listProjects(user),
      listDepartments(user).catch(() => []),
      listCategories(user),
      listTaskSavedViews(user),
      sp.drawer
        ? getTask(user, sp.drawer).catch(() => null)
        : Promise.resolve(null),
    ]);

  let timeEntries: DrawerTimeEntry[] = [];
  if (drawerRaw) {
    try {
      const rows = await listTimesheetEntriesForTask(user, drawerRaw.id);
      timeEntries = rows.map((e) => ({
        ...e,
        workDate: e.workDate.toLocaleDateString(undefined, {
          day: "2-digit",
          month: "short",
        }),
      }));
    } catch {
      timeEntries = [];
    }
  }

  const workspaceTasks = tasks.map((t) => ({
    id: t.id,
    code: t.code,
    title: t.title,
    status: t.status,
    priority: t.priority,
    description: t.description,
    projectId: t.projectId,
    assigneeNames: t.assignments.map((a) => a.employee.fullName).join(", "),
    subtasks: [] as { id: string; title: string; isDone: boolean }[],
    activities: [] as { id: string; type: string; createdAt: string; actorName: string }[],
    estimateHours: t.currentEstimateHours?.toString() ?? null,
    actualHours: t.actualHours?.toString() ?? "0",
    timeEntries: [] as DrawerTimeEntry[],
  }));

  // Enrich drawer target with subtasks/activity/time when requested
  if (drawerRaw) {
    const idx = workspaceTasks.findIndex((t) => t.id === drawerRaw.id);
    const enriched = {
      id: drawerRaw.id,
      code: drawerRaw.code,
      title: drawerRaw.title,
      status: drawerRaw.status,
      priority: drawerRaw.priority,
      description: drawerRaw.description,
      projectId: drawerRaw.projectId,
      assigneeNames: drawerRaw.assignments.map((a) => a.employee.fullName).join(", "),
      subtasks: drawerRaw.subtasks.map((s) => ({
        id: s.id,
        title: s.title,
        isDone: s.isDone,
      })),
      activities: drawerRaw.activities.map((a) => ({
        id: a.id,
        type: a.type,
        createdAt: a.createdAt.toLocaleString(),
        actorName: a.actor.fullName,
      })),
      estimateHours: drawerRaw.currentEstimateHours?.toString() ?? null,
      actualHours: drawerRaw.actualHours?.toString() ?? "0",
      timeEntries,
    };
    if (idx >= 0) workspaceTasks[idx] = enriched;
    else workspaceTasks.unshift(enriched);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Tasks"
        description="Table and board workspace. Open a row for the quick drawer, or the full page for deep work."
        actions={
          <>
            {can(user, "task:create") ? (
              <Link href="/tasks/new">
                <Button type="button">New task</Button>
              </Link>
            ) : null}
            {can(user, "task:propose") ? (
              <Link href="/tasks/propose">
                <Button variant="secondary" type="button">
                  Propose
                </Button>
              </Link>
            ) : null}
          </>
        }
      />

      <TaskWorkspace
        tasks={workspaceTasks}
        projects={projects.map((p) => ({ id: p.id, name: p.name }))}
        departments={departments.map((d) => ({ id: d.id, name: d.name }))}
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        savedViews={savedViews}
        filters={{
          view,
          mine,
          projectId,
          status,
          drawerId: sp.drawer,
        }}
        canCreate={can(user, "task:create")}
      />
    </div>
  );
}
