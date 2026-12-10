import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import {
  listCriteriaManage,
  listReviewQueue,
} from "@/services/quality/review";
import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/ui/pill";
import { EmptyState, DeniedState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";
import { PageSection, selectClassName } from "@/components/layout/form-panel";
import { SectionTabs } from "@/components/layout/section-tabs";
import { humanizeStatus, taskStatusTone } from "@/lib/format/status";
import { CriterionCreateSheet } from "@/components/quality/criterion-create-sheet";

export default async function ReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{
    departmentId?: string;
    assigneeId?: string;
    sort?: string;
    tab?: string;
  }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "quality:review") && !can(user, "quality_criteria:manage")) {
    return <DeniedState title="Reviews" />;
  }

  const sp = await searchParams;
  const tab = sp.tab === "criteria" ? "criteria" : "queue";

  const queue = can(user, "quality:review")
    ? await listReviewQueue(user, {
        departmentId: sp.departmentId || undefined,
        assigneeId: sp.assigneeId || undefined,
        sort: sp.sort === "newest" ? "newest" : "oldest",
      })
    : [];

  const departments = await prisma.department.findMany({
    where: { isActive: true, deletedAt: null },
    orderBy: { name: "asc" },
  });
  const employees = await prisma.employee.findMany({
    where: { status: "active", deletedAt: null },
    orderBy: { fullName: "asc" },
    take: 200,
  });

  const canManage = can(user, "quality_criteria:manage");
  const criteria = canManage ? await listCriteriaManage(user) : [];

  const queuePanel = (
    <div className="space-y-4">
      <form className="flex flex-wrap gap-2 items-end" method="get">
        <label className="text-xs text-[var(--text-muted)]">
          Department
          <select
            name="departmentId"
            defaultValue={sp.departmentId ?? ""}
            className={`mt-1 block ${selectClassName} min-w-[10rem]`}
          >
            <option value="">All</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-[var(--text-muted)]">
          Assignee
          <select
            name="assigneeId"
            defaultValue={sp.assigneeId ?? ""}
            className={`mt-1 block ${selectClassName} min-w-[10rem]`}
          >
            <option value="">All</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-[var(--text-muted)]">
          Sort
          <select
            name="sort"
            defaultValue={sp.sort ?? "oldest"}
            className={`mt-1 block ${selectClassName}`}
          >
            <option value="oldest">Oldest first</option>
            <option value="newest">Newest first</option>
          </select>
        </label>
        <Button type="submit" size="sm" variant="secondary">
          Filter
        </Button>
      </form>

      {queue.length === 0 ? (
        <EmptyState title="Queue empty" description="No tasks awaiting review." />
      ) : (
        <div className="grid gap-2">
          {queue.map((task) => (
            <div
              key={task.id}
              className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface-1)] px-4 py-3 flex flex-wrap items-center gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/reviews/${task.id}`}
                    className="font-medium text-sm no-underline text-[var(--text)] hover:text-[var(--accent-text)]"
                  >
                    {task.title}
                  </Link>
                  <Pill tone={taskStatusTone("submitted_for_review")}>
                    {humanizeStatus("submitted_for_review")}
                  </Pill>
                </div>
                <div className="mt-1 text-xs text-[var(--text-muted)] flex flex-wrap gap-3">
                  <span>{task.department.name}</span>
                  <span>
                    {task.assignments.map((a) => a.employee.fullName).join(", ")}
                  </span>
                  <span>Evidence {task.evidenceItems.length}</span>
                  <span className="font-mono">
                    Cycle {(task.qualityReviews?.length ?? 0) + 1}
                  </span>
                </div>
              </div>
              <Link
                href={`/reviews/${task.id}`}
                className="text-sm text-[var(--accent-text)] no-underline hover:underline"
              >
                Open workspace
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const criteriaPanel = (
    <PageSection
      title="Quality criteria"
      description="Department or global scoring criteria for reviews."
      actions={
        <CriterionCreateSheet
          departments={departments.map((d) => ({ id: d.id, name: d.name }))}
        />
      }
    >
      <ul className="text-sm space-y-2 max-w-xl">
        {criteria.map((c) => (
          <li key={c.id} className="flex justify-between gap-2 border-b border-[var(--border)] pb-2">
            <span>
              {c.name}
              {!c.isActive ? (
                <span className="text-[var(--text-muted)]"> (inactive)</span>
              ) : null}
            </span>
            <span className="text-xs text-[var(--text-muted)] font-mono">
              {c.departmentId ?? "global"}
            </span>
          </li>
        ))}
      </ul>
    </PageSection>
  );

  const tabs = [
    {
      value: "queue",
      label: "Queue",
      count: queue.length,
      content: queuePanel,
    },
    ...(canManage
      ? [
          {
            value: "criteria",
            label: "Criteria",
            count: criteria.length,
            content: criteriaPanel,
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Reviews"
        description="Review submitted work in the workspace. Criteria live on a separate tab."
      />
      <SectionTabs items={tabs} defaultValue={tab} />
    </div>
  );
}
