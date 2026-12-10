import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { getProject } from "@/services/project/crud";
import { listEmployees } from "@/services/employee/crud";
import {
  removeProjectMemberAction,
  transitionProjectAction,
} from "@/app/actions/projects";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/ui/pill";
import { AppError } from "@/lib/errors";
import { canTransitionProject } from "@/lib/work/transitions";
import { healthLabel, healthTone } from "@/lib/work/project-health";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";
import { humanizeStatus, taskStatusTone } from "@/lib/format/status";
import { AddProjectMemberSheet } from "@/components/work/add-member-sheet";

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;

  let project;
  try {
    project = await getProject(user, id);
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  }

  const canUpdate = can(user, "project:update", {
    departmentId: project.departmentId,
    isProjectMember: project.members.some((m) => m.employeeId === user.employeeId),
  });
  const employees = canUpdate ? await listEmployees(user) : [];
  const nextStatuses = ["active", "on_hold", "completed", "cancelled"].filter((s) =>
    canTransitionProject(project.status, s),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={project.name}
        description={
          <span className="font-mono">
            {project.code} · <span className="capitalize">{project.type}</span>
          </span>
        }
        actions={
          <>
            <Pill tone={healthTone(project.health.health)}>
              {healthLabel(project.health.health)}
            </Pill>
            <Pill tone={taskStatusTone(project.status)}>{humanizeStatus(project.status)}</Pill>
            {project.status === "completed" ? (
              <Link
                href={`/projects/${project.id}/print`}
                className="text-sm text-[var(--accent-text)] no-underline"
              >
                Print summary
              </Link>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Card elevated>
          <CardHeader>
            <h2 className="text-sm font-semibold tracking-tight">Details</h2>
          </CardHeader>
          <CardBody className="text-sm grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-2 break-words">
            <span className="text-[var(--text-muted)]">Department</span>
            <span>{project.department.name}</span>
            <span className="text-[var(--text-muted)]">Owner</span>
            <span>{project.owner.fullName}</span>
            <span className="text-[var(--text-muted)]">Version</span>
            <span className="font-mono">{project.version}</span>
          </CardBody>
        </Card>

        {canUpdate && nextStatuses.length > 0 ? (
          <Card elevated>
            <CardHeader>
              <h2 className="text-sm font-semibold tracking-tight">Status</h2>
            </CardHeader>
            <CardBody className="flex flex-wrap gap-2">
              {nextStatuses.map((s) => (
                <form key={s} action={transitionProjectAction}>
                  <input type="hidden" name="id" value={project.id} />
                  <input type="hidden" name="toStatus" value={s} />
                  <input type="hidden" name="version" value={project.version} />
                  <Button type="submit" variant="secondary" size="sm">
                    Move to {s}
                  </Button>
                </form>
              ))}
            </CardBody>
          </Card>
        ) : null}
      </div>

      <Card elevated>
        <CardHeader className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-tight">Members</h2>
          {canUpdate && employees.length > 0 ? (
            <AddProjectMemberSheet
              projectId={project.id}
              employees={employees.map((e) => ({ id: e.id, fullName: e.fullName }))}
            />
          ) : null}
        </CardHeader>
        <CardBody className="space-y-2 text-sm">
          <ul className="space-y-1">
            {project.members.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2">
                <span>{m.employee.fullName}</span>
                {canUpdate ? (
                  <form action={removeProjectMemberAction}>
                    <input type="hidden" name="projectId" value={project.id} />
                    <input type="hidden" name="employeeId" value={m.employeeId} />
                    <Button type="submit" variant="ghost" size="sm">
                      Remove
                    </Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      <Card elevated>
        <CardHeader>
          <h2 className="text-sm font-semibold tracking-tight">Tasks</h2>
          {can(user, "task:create") ? (
            <Link href={`/tasks/new?projectId=${project.id}`} className="text-sm">
              New task
            </Link>
          ) : null}
        </CardHeader>
        <CardBody className="space-y-2 text-sm">
          {project.tasks.length === 0 ? (
            <p className="text-[var(--text-muted)]">No tasks yet.</p>
          ) : (
            project.tasks.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2 last:border-0">
                <Link href={`/tasks/${t.id}`}>{t.title}</Link>
                <Pill tone={taskStatusTone(t.status)}>{humanizeStatus(t.status)}</Pill>
              </div>
            ))
          )}
        </CardBody>
      </Card>

      <Card elevated>
        <CardHeader>
          <h2 className="text-sm font-semibold tracking-tight">Activity</h2>
        </CardHeader>
        <CardBody className="space-y-2 text-sm">
          {project.activity.length === 0 ? (
            <EmptyState
              title="No activity yet"
              description="Task changes on this project will appear here."
            />
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {project.activity.map((a) => (
                <li key={a.id} className="py-2 flex flex-col gap-0.5">
                  <span className="text-[var(--text)]">
                    <span className="font-medium">{a.actor.fullName}</span> · {a.type.replace(/_/g, " ")}
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">
                    <Link href={`/tasks/${a.taskId}`} className="font-mono">
                      {a.taskCode}
                    </Link>{" "}
                    {a.taskTitle} ·{" "}
                    <time dateTime={a.createdAt.toISOString()}>
                      {a.createdAt.toLocaleString()}
                    </time>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
