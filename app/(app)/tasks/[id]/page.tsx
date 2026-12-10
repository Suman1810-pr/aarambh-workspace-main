import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import {
  getTask,
  listComplexityLevels,
  listTasks,
} from "@/services/task/crud";
import { listEmployees } from "@/services/employee/crud";
import { getActiveTimer } from "@/services/timer/crud";
import { AppError } from "@/lib/errors";
import { TaskDetailView } from "@/components/work/task-detail-view";

function fmtDateTime(d: Date | null | undefined): string | null {
  if (!d) return null;
  return d.toISOString().slice(0, 16).replace("T", " ");
}

export default async function TaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;

  let task;
  try {
    task = await getTask(user, id);
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  }

  const isAssignee = task.assignments.some((a) => a.employeeId === user.employeeId);
  const canAssign = can(user, "task:assign", { departmentId: task.departmentId });
  const canApproveProposal = can(user, "task:approve_proposal", {
    departmentId: task.departmentId,
  });
  const canCancel = can(user, "task:cancel", { departmentId: task.departmentId });
  const canUpdate = can(user, "task:update", {
    departmentId: task.departmentId,
    isAssignee,
    creatorEmployeeId: task.creatorId,
  });
  const canComment = can(user, "task:comment", {
    departmentId: task.departmentId,
    isAssignee,
    creatorEmployeeId: task.creatorId,
  });
  const canRequestDeadline = can(user, "deadline_revision:request", {
    departmentId: task.departmentId,
    isAssignee,
    creatorEmployeeId: task.creatorId,
  });
  const canApproveDeadline = can(user, "deadline_revision:approve", {
    departmentId: task.departmentId,
  });
  const canRequestEstimate = can(user, "estimate_revision:request", {
    departmentId: task.departmentId,
    isAssignee,
    creatorEmployeeId: task.creatorId,
  });
  const canApproveEstimate = can(user, "estimate_revision:approve", {
    departmentId: task.departmentId,
  });

  const employees = canAssign || canApproveProposal ? await listEmployees(user) : [];
  const complexities = canAssign || canApproveProposal ? await listComplexityLevels() : [];
  const otherTasks =
    canUpdate ? (await listTasks(user)).filter((t) => t.id !== task.id) : [];
  const activeTimer = user.employeeId ? await getActiveTimer(user) : null;
  const timingThis = activeTimer?.taskId === task.id;
  const canSubmit =
    isAssignee &&
    can(user, "task:submit", { isAssignee, isSelf: true }) &&
    (task.status === "in_progress" || task.status === "rework_required");
  const canEvidence =
    isAssignee && can(user, "evidence:upload", { isAssignee, isSelf: true });

  return (
    <TaskDetailView
      task={{
        id: task.id,
        code: task.code,
        title: task.title,
        status: task.status,
        version: task.version,
        description: task.description,
        departmentId: task.departmentId,
        departmentName: task.department.name,
        categoryName: task.category.name,
        creatorName: task.creator?.fullName ?? task.createdByUser?.email ?? "Super Admin",
        creatorId: task.creatorId ?? "",
        projectId: task.projectId,
        projectCode: task.project?.code ?? null,
        estimateHours: task.currentEstimateHours
          ? String(task.currentEstimateHours)
          : null,
        actualHours:
          task.actualHours != null ? String(task.actualHours) : "0",
        deadlineLabel: fmtDateTime(task.currentDeadline),
        assigneeNames: task.assignments.map((a) => a.employee.fullName).join(", "),
        checklistItems: task.checklistItems.map((item) => ({
          id: item.id,
          label: item.label,
          isDone: item.isDone,
          isMandatory: item.isMandatory,
        })),
        subtasks: task.subtasks.map((s) => ({
          id: s.id,
          title: s.title,
          isDone: s.isDone,
        })),
        comments: task.comments.map((c) => ({
          id: c.id,
          body: c.body,
          authorName: c.author.fullName,
          createdLabel: fmtDateTime(c.createdAt) ?? "",
        })),
        dependencies: task.dependencies.map((d) => ({
          key: `${d.taskId}-${d.dependsOnTaskId}`,
          dependsOnTaskId: d.dependsOnTaskId,
          dependsOnTitle: d.dependsOn.title,
        })),
        estimateRevisions: task.estimateRevisions.map((r) => ({
          id: r.id,
          status: r.status,
          newValue: String(r.newValue),
        })),
        deadlineRevisions: task.deadlineRevisions.map((r) => ({
          id: r.id,
          status: r.status,
          newValueLabel: fmtDateTime(r.newValue) ?? "",
        })),
        activities: task.activities.map((a) => ({
          id: a.id,
          type: a.type,
          actorName: a.actor.fullName,
          createdLabel: fmtDateTime(a.createdAt) ?? "",
        })),
        evidence: (task.evidenceItems ?? []).map((e) => ({
          id: e.id,
          type: e.type,
          cycleNo: e.cycleNo,
          fileAssetId: e.fileAssetId,
          url: e.url,
        })),
      }}
      flags={{
        isAssignee,
        canAssign,
        canApproveProposal,
        canCancel,
        canUpdate,
        canComment,
        canRequestDeadline,
        canApproveDeadline,
        canRequestEstimate,
        canApproveEstimate,
        canSubmit,
        canEvidence,
        timingThis: Boolean(timingThis),
      }}
      employees={employees.map((e) => ({ id: e.id, fullName: e.fullName }))}
      complexities={complexities.map((c) => ({
        id: c.id,
        key: c.key,
        multiplier: String(c.multiplier),
      }))}
      otherTasks={otherTasks.map((t) => ({
        id: t.id,
        code: t.code,
        title: t.title,
      }))}
      activeTimer={
        activeTimer?.taskId
          ? {
              id: activeTimer.id,
              status: activeTimer.status,
              taskId: activeTimer.taskId,
            }
          : null
      }
    />
  );
}
