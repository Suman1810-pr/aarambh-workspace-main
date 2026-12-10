import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import {
  getReviewWorkspaceTask,
  listCriteriaForTask,
  listReviewQueue,
} from "@/services/quality/review";
import { ReviewWorkspace } from "@/components/quality/review-workspace";
import { DeniedState } from "@/components/ui/feedback";
import { AppError } from "@/lib/errors";

export default async function ReviewWorkspacePage({
  params,
}: {
  params: Promise<{ taskId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "quality:review")) {
    return <DeniedState title="Review workspace" />;
  }

  const { taskId } = await params;
  let task;
  try {
    task = await getReviewWorkspaceTask(user, taskId);
  } catch (e) {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  }

  if (task.status !== "submitted_for_review") {
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">{task.title}</h1>
        <p className="text-sm text-[var(--text-muted)]">
          This task is not in the review queue (status: {task.status}).
        </p>
        <Link href="/reviews">Back to queue</Link>
      </div>
    );
  }

  const criteria = await listCriteriaForTask(task.departmentId);
  const queue = await listReviewQueue(user);
  const idx = queue.findIndex((t) => t.id === task.id);
  const prevTaskId = idx > 0 ? queue[idx - 1]!.id : null;
  const nextTaskId = idx >= 0 && idx < queue.length - 1 ? queue[idx + 1]!.id : null;

  const cycleNo = task.qualityReviews.length + 1;
  const evidence = task.evidenceItems
    .filter((e) => e.cycleNo === cycleNo || task.qualityReviews.length === 0)
    .map((e) => ({
      id: e.id,
      type: e.type,
      url: e.url,
      fileAssetId: e.fileAssetId,
      mimeType: e.fileAsset?.mimeType ?? null,
      originalName: e.fileAsset?.originalName ?? null,
    }));

  return (
    <div className="space-y-4">
      <Link href="/reviews" className="text-sm text-[var(--text-muted)]">
        ← Review queue
      </Link>
      <ReviewWorkspace
        taskId={task.id}
        taskTitle={task.title}
        version={task.version}
        departmentName={task.department.name}
        criteria={criteria.map((c) => ({ id: c.id, name: c.name }))}
        evidence={evidence}
        assignees={task.assignments.map((a) => ({
          id: a.employeeId,
          fullName: a.employee.fullName,
        }))}
        prevTaskId={prevTaskId}
        nextTaskId={nextTaskId}
        canOverride={can(user, "rework_cause:override")}
      />
    </div>
  );
}
