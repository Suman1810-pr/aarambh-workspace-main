import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { StatusStrip } from "@/components/layout/status-strip";
import {
  ActionToolbar,
  ActionToolbarDivider,
  RevealAction,
} from "@/components/layout/action-toolbar";
import { SectionTabs } from "@/components/layout/section-tabs";
import {
  FormPanel,
  MetaGrid,
  PageSection,
  selectClassName,
  textareaClassName,
} from "@/components/layout/form-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pill } from "@/components/ui/pill";
import { EmptyState } from "@/components/ui/feedback";
import { humanizeStatus, taskStatusTone } from "@/lib/format/status";
import { cn } from "@/lib/utils";
import {
  addChecklistAction,
  addCommentAction,
  addDependencyAction,
  addSubtaskAction,
  approveDeadlineRevisionAction,
  approveEstimateRevisionAction,
  approveProposalAction,
  assignTaskAction,
  cancelTaskAction,
  holdTaskAction,
  rejectProposalAction,
  requestDeadlineRevisionAction,
  requestEstimateRevisionAction,
  resumeTaskAction,
  setTaskRecurrenceAction,
  toggleChecklistAction,
  toggleSubtaskAction,
} from "@/app/actions/tasks";
import {
  pauseTimerAction,
  resumeTimerAction,
  startTimerAction,
  stopTimerAction,
} from "@/app/actions/timers";
import {
  addEvidenceFileAction,
  addEvidenceUrlAction,
  submitForReviewAction,
} from "@/app/actions/evidence";

type EmployeeOpt = { id: string; fullName: string };
type ComplexityOpt = { id: string; key: string; multiplier: unknown };
type TaskOpt = { id: string; code: string; title: string };

export type TaskDetailModel = {
  id: string;
  code: string;
  title: string;
  status: string;
  version: number;
  description: string | null;
  departmentId: string;
  departmentName: string;
  categoryName: string;
  creatorName: string;
  creatorId: string;
  projectId: string | null;
  projectCode: string | null;
  estimateHours: string | null;
  actualHours: string;
  deadlineLabel: string | null;
  assigneeNames: string;
  checklistItems: { id: string; label: string; isDone: boolean; isMandatory: boolean }[];
  subtasks: { id: string; title: string; isDone: boolean }[];
  comments: { id: string; body: string; authorName: string; createdLabel: string }[];
  dependencies: { key: string; dependsOnTaskId: string; dependsOnTitle: string }[];
  estimateRevisions: {
    id: string;
    status: string;
    newValue: string;
  }[];
  deadlineRevisions: {
    id: string;
    status: string;
    newValueLabel: string;
  }[];
  activities: { id: string; type: string; actorName: string; createdLabel: string }[];
  evidence: {
    id: string;
    type: string;
    cycleNo: number;
    fileAssetId: string | null;
    url: string | null;
  }[];
};

export function TaskDetailView({
  task,
  flags,
  employees,
  complexities,
  otherTasks,
  activeTimer,
}: {
  task: TaskDetailModel;
  flags: {
    isAssignee: boolean;
    canAssign: boolean;
    canApproveProposal: boolean;
    canCancel: boolean;
    canUpdate: boolean;
    canComment: boolean;
    canRequestDeadline: boolean;
    canApproveDeadline: boolean;
    canRequestEstimate: boolean;
    canApproveEstimate: boolean;
    canSubmit: boolean;
    canEvidence: boolean;
    timingThis: boolean;
  };
  employees: EmployeeOpt[];
  complexities: ComplexityOpt[];
  otherTasks: TaskOpt[];
  activeTimer: { id: string; status: string; taskId: string } | null;
}) {
  const tone = taskStatusTone(task.status);
  const statusLabel = humanizeStatus(task.status);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={task.title}
        description={
          <>
            <span className="font-mono tabular-nums">{task.code}</span>
            {task.projectId && task.projectCode ? (
              <>
                {" · "}
                <Link
                  href={`/projects/${task.projectId}`}
                  className="text-[var(--accent-text)] no-underline hover:underline"
                >
                  {task.projectCode}
                </Link>
              </>
            ) : null}
          </>
        }
        actions={
          flags.canSubmit ? (
            <form action={submitForReviewAction}>
              <input type="hidden" name="taskId" value={task.id} />
              <input type="hidden" name="version" value={task.version} />
              <Button type="submit">Submit for review</Button>
            </form>
          ) : null
        }
      />

      <StatusStrip
        leading={<Pill tone={tone}>{statusLabel}</Pill>}
        items={[
          { label: "Deadline", value: task.deadlineLabel ?? "—", mono: true },
          {
            label: "Estimate",
            value: task.estimateHours ? `${task.estimateHours} h` : "—",
            mono: true,
          },
          { label: "Actual", value: `${task.actualHours} h`, mono: true },
          { label: "Assignees", value: task.assigneeNames || "—" },
          { label: "Department", value: task.departmentName },
        ]}
      />

      <ActionToolbar>
        {flags.isAssignee &&
        (task.status === "assigned" || task.status === "in_progress") &&
        !activeTimer ? (
          <form action={startTimerAction}>
            <input type="hidden" name="taskId" value={task.id} />
            <Button type="submit" size="sm">
              Start timer
            </Button>
          </form>
        ) : null}

        {flags.timingThis && activeTimer ? (
          <>
            {activeTimer.status === "running" ? (
              <form action={pauseTimerAction}>
                <input type="hidden" name="sessionId" value={activeTimer.id} />
                <Button type="submit" variant="secondary" size="sm">
                  Pause
                </Button>
              </form>
            ) : (
              <form action={resumeTimerAction}>
                <input type="hidden" name="sessionId" value={activeTimer.id} />
                <Button type="submit" variant="secondary" size="sm">
                  Resume timer
                </Button>
              </form>
            )}
            <RevealAction label="Stop timer" danger>
              <form action={stopTimerAction} className="flex gap-2 items-end">
                <input type="hidden" name="sessionId" value={activeTimer.id} />
                <input type="hidden" name="taskId" value={task.id} />
                <Input
                  name="description"
                  required
                  placeholder="What did you work on?"
                  className="flex-1 min-w-[12rem]"
                />
                <Button type="submit" variant="danger" size="sm">
                  Stop
                </Button>
              </form>
            </RevealAction>
          </>
        ) : null}

        <ActionToolbarDivider />

        {(task.status === "assigned" || task.status === "in_progress") &&
        (flags.isAssignee || flags.canUpdate) ? (
          <RevealAction label="Hold">
            <form action={holdTaskAction} className="flex gap-2 items-end">
              <input type="hidden" name="taskId" value={task.id} />
              <input type="hidden" name="version" value={task.version} />
              <Input name="reason" placeholder="Hold reason" required className="flex-1" />
              <Button type="submit" variant="secondary" size="sm">
                Hold
              </Button>
            </form>
          </RevealAction>
        ) : null}

        {task.status === "on_hold" ? (
          <form action={resumeTaskAction}>
            <input type="hidden" name="taskId" value={task.id} />
            <input type="hidden" name="version" value={task.version} />
            <Button type="submit" variant="secondary" size="sm">
              Resume
            </Button>
          </form>
        ) : null}

        {flags.canCancel && !["approved", "cancelled"].includes(task.status) ? (
          <RevealAction label="Cancel" danger>
            <form action={cancelTaskAction} className="flex gap-2 items-end">
              <input type="hidden" name="taskId" value={task.id} />
              <input type="hidden" name="version" value={task.version} />
              <Input name="reason" placeholder="Cancel reason" required className="flex-1" />
              <Button type="submit" variant="danger" size="sm">
                Confirm cancel
              </Button>
            </form>
          </RevealAction>
        ) : null}

        {task.status === "new" && flags.canAssign ? (
          <RevealAction label="Assign" variant="default">
            <form action={assignTaskAction} className="flex flex-col gap-2 w-full max-w-md">
              <input type="hidden" name="taskId" value={task.id} />
              <input type="hidden" name="version" value={task.version} />
              <select name="employeeId" required className={selectClassName}>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName}
                  </option>
                ))}
              </select>
              <select name="complexityLevelId" required className={selectClassName}>
                {complexities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.key} (×{String(c.multiplier)})
                  </option>
                ))}
              </select>
              <Input name="estimateHours" required defaultValue="8.00" />
              <Input name="deadline" type="datetime-local" required />
              <Button type="submit" size="sm">
                Assign
              </Button>
            </form>
          </RevealAction>
        ) : null}

        {task.status === "pending_approval" && flags.canApproveProposal ? (
          <>
            <RevealAction label="Approve & assign" variant="default">
              <form
                action={approveProposalAction}
                className="flex flex-col gap-2 w-full max-w-md"
              >
                <input type="hidden" name="taskId" value={task.id} />
                <input type="hidden" name="version" value={task.version} />
                <select name="employeeId" required className={selectClassName}>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName}
                    </option>
                  ))}
                </select>
                <select name="complexityLevelId" required className={selectClassName}>
                  {complexities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.key}
                    </option>
                  ))}
                </select>
                <Input
                  name="estimateHours"
                  required
                  defaultValue={task.estimateHours ?? "8.00"}
                />
                <Input name="deadline" type="datetime-local" required />
                <Button type="submit" size="sm">
                  Approve & assign
                </Button>
              </form>
            </RevealAction>
            <RevealAction label="Reject" danger>
              <form
                action={rejectProposalAction}
                className="flex gap-2 items-end w-full max-w-md"
              >
                <input type="hidden" name="taskId" value={task.id} />
                <input type="hidden" name="version" value={task.version} />
                <Input name="reason" required placeholder="Reason" minLength={3} className="flex-1" />
                <Button type="submit" variant="danger" size="sm">
                  Reject
                </Button>
              </form>
            </RevealAction>
          </>
        ) : null}
      </ActionToolbar>

      <SectionTabs
        defaultValue="overview"
        items={[
          {
            value: "overview",
            label: "Overview",
            content: (
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
                <PageSection title="Details" description="Core context for this task.">
                  <MetaGrid
                    items={[
                      { label: "Category", value: task.categoryName },
                      { label: "Creator", value: task.creatorName },
                      { label: "Version", value: String(task.version), mono: true },
                      {
                        label: "Project",
                        value:
                          task.projectId && task.projectCode ? (
                            <Link
                              href={`/projects/${task.projectId}`}
                              className="text-[var(--accent-text)] no-underline hover:underline"
                            >
                              {task.projectCode}
                            </Link>
                          ) : (
                            "—"
                          ),
                      },
                    ]}
                  />
                  {task.description ? (
                    <p className="mt-4 text-sm text-[var(--text)] whitespace-pre-wrap max-w-2xl leading-relaxed">
                      {task.description}
                    </p>
                  ) : (
                    <p className="mt-4 text-sm text-[var(--text-muted)]">No description.</p>
                  )}
                </PageSection>

                <PageSection
                  title="Checklist & subtasks"
                  description="Track delivery steps without leaving the overview."
                >
                  <div className="space-y-5">
                    <ChecklistBlock
                      taskId={task.id}
                      items={task.checklistItems}
                      canUpdate={flags.canUpdate}
                    />
                    <SubtasksBlock
                      taskId={task.id}
                      items={task.subtasks}
                      canUpdate={flags.canUpdate}
                    />
                  </div>
                </PageSection>
              </div>
            ),
          },
          {
            value: "evidence",
            label: "Evidence",
            count: task.evidence.length,
            content: (
              <EvidenceBlock
                taskId={task.id}
                version={task.version}
                evidence={task.evidence}
                canEvidence={
                  flags.canEvidence &&
                  (task.status === "in_progress" || task.status === "rework_required")
                }
                canSubmit={flags.canSubmit}
                status={task.status}
              />
            ),
          },
          {
            value: "discussion",
            label: "Discussion",
            count: task.comments.length,
            content: (
              <DiscussionBlock
                taskId={task.id}
                comments={task.comments}
                canComment={flags.canComment}
                dependencies={task.dependencies}
                otherTasks={otherTasks}
                canUpdate={flags.canUpdate}
              />
            ),
          },
          {
            value: "revisions",
            label: "Revisions",
            content: (
              <RevisionsBlock
                task={task}
                flags={flags}
              />
            ),
          },
          {
            value: "activity",
            label: "Activity",
            count: task.activities.length,
            content: (
              <PageSection title="Activity" description="Recent events on this task.">
                {task.activities.length === 0 ? (
                  <EmptyState title="No activity yet" description="Events will appear here as work progresses." />
                ) : (
                  <ol className="space-y-2 max-w-2xl">
                    {task.activities.map((a) => (
                      <li
                        key={a.id}
                        className="flex flex-wrap gap-x-2 gap-y-0.5 text-sm border-b border-[var(--border)] pb-2 last:border-0"
                      >
                        <span className="font-mono text-[12px] tabular-nums text-[var(--text-subtle)]">
                          {a.createdLabel}
                        </span>
                        <span className="text-[var(--text)]">{a.actorName}</span>
                        <span className="text-[var(--text-muted)]">{humanizeStatus(a.type)}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </PageSection>
            ),
          },
        ]}
      />
    </div>
  );
}

function ChecklistBlock({
  taskId,
  items,
  canUpdate,
}: {
  taskId: string;
  items: TaskDetailModel["checklistItems"];
  canUpdate: boolean;
}) {
  return (
    <div className="space-y-2">
      <div className="text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">
        Checklist
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">No checklist items.</p>
      ) : (
        <ul className="space-y-1">
          {items.map((item) => (
            <li key={item.id}>
              <form action={toggleChecklistAction} className="flex items-center gap-2">
                <input type="hidden" name="taskId" value={taskId} />
                <input type="hidden" name="itemId" value={item.id} />
                <Button type="submit" variant="ghost" size="sm" className="px-2 min-h-9" aria-label={item.isDone ? "Mark incomplete" : "Mark complete"}>
                  <span
                    className={cn(
                      "size-4 rounded border grid place-items-center text-[10px]",
                      item.isDone
                        ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--text-on-accent)]"
                        : "border-[var(--border-control)]",
                    )}
                    aria-hidden
                  >
                    {item.isDone ? "✓" : ""}
                  </span>
                </Button>
                <span className={item.isDone ? "text-sm line-through text-[var(--text-muted)]" : "text-sm"}>
                  {item.label}
                  {item.isMandatory ? " *" : ""}
                </span>
              </form>
            </li>
          ))}
        </ul>
      )}
      {canUpdate ? (
        <FormPanel width="md" className="pt-1">
          <form action={addChecklistAction} className="flex flex-wrap gap-2 items-center">
            <input type="hidden" name="taskId" value={taskId} />
            <Input name="label" placeholder="Checklist item" required className="flex-1 min-w-[10rem]" />
            <label className="text-xs flex items-center gap-1.5 text-[var(--text-muted)]">
              <input type="checkbox" name="mandatory" className="size-3.5" />
              Required
            </label>
            <Button type="submit" variant="secondary" size="sm">
              Add
            </Button>
          </form>
        </FormPanel>
      ) : null}
    </div>
  );
}

function SubtasksBlock({
  taskId,
  items,
  canUpdate,
}: {
  taskId: string;
  items: TaskDetailModel["subtasks"];
  canUpdate: boolean;
}) {
  return (
    <div className="space-y-2">
      <div className="text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">
        Subtasks
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">No subtasks.</p>
      ) : (
        <ul className="space-y-1">
          {items.map((s) => (
            <li key={s.id}>
              <form action={toggleSubtaskAction} className="flex items-center gap-2">
                <input type="hidden" name="taskId" value={taskId} />
                <input type="hidden" name="subtaskId" value={s.id} />
                <Button type="submit" variant="ghost" size="sm" className="px-2 min-h-9" aria-label={s.isDone ? "Mark incomplete" : "Mark complete"}>
                  <span
                    className={cn(
                      "size-4 rounded border grid place-items-center text-[10px]",
                      s.isDone
                        ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--text-on-accent)]"
                        : "border-[var(--border-control)]",
                    )}
                    aria-hidden
                  >
                    {s.isDone ? "✓" : ""}
                  </span>
                </Button>
                <span className={s.isDone ? "text-sm line-through text-[var(--text-muted)]" : "text-sm"}>
                  {s.title}
                </span>
              </form>
            </li>
          ))}
        </ul>
      )}
      {canUpdate ? (
        <FormPanel width="md" className="pt-1">
          <form action={addSubtaskAction} className="flex gap-2">
            <input type="hidden" name="taskId" value={taskId} />
            <Input name="title" placeholder="Subtask" required className="flex-1" />
            <Button type="submit" variant="secondary" size="sm">
              Add
            </Button>
          </form>
        </FormPanel>
      ) : null}
    </div>
  );
}

function EvidenceBlock({
  taskId,
  version,
  evidence,
  canEvidence,
  canSubmit,
  status,
}: {
  taskId: string;
  version: number;
  evidence: TaskDetailModel["evidence"];
  canEvidence: boolean;
  canSubmit: boolean;
  status: string;
}) {
  return (
    <PageSection
      title="Evidence & review"
      description="Attach proof of work, then submit when ready."
      actions={
        canSubmit ? (
          <form action={submitForReviewAction}>
            <input type="hidden" name="taskId" value={taskId} />
            <input type="hidden" name="version" value={version} />
            <Button type="submit" size="sm">
              Submit for review
            </Button>
          </form>
        ) : null
      }
    >
      {evidence.length === 0 ? (
        <EmptyState
          title="No evidence yet"
          description={
            canEvidence
              ? "Add a URL or upload a file before submitting."
              : "Evidence will appear here when attached."
          }
        />
      ) : (
        <ul className="space-y-2 max-w-2xl text-sm">
          {evidence.map((e) => (
            <li
              key={e.id}
              className="flex flex-wrap items-baseline gap-2 border-b border-[var(--border)] pb-2"
            >
              <span className="text-xs uppercase tracking-wide text-[var(--text-subtle)]">
                {humanizeStatus(e.type)} · c{e.cycleNo}
              </span>
              {e.fileAssetId ? (
                <a href={`/api/evidence/${e.id}/file`} className="text-[var(--accent-text)]">
                  File
                </a>
              ) : (
                <a href={e.url ?? "#"} className="break-all text-[var(--accent-text)]">
                  {e.url ?? e.type}
                </a>
              )}
            </li>
          ))}
        </ul>
      )}

      {canEvidence ? (
        <FormPanel width="lg" className="mt-4 space-y-3">
          <form action={addEvidenceUrlAction} className="grid gap-2 sm:grid-cols-[10rem_1fr_auto]">
            <input type="hidden" name="taskId" value={taskId} />
            <select name="type" required className={selectClassName} defaultValue="website_url">
              <option value="website_url">Website URL</option>
              <option value="repository_url">Repository URL</option>
              <option value="design_link">Design link</option>
              <option value="seo_report">SEO report</option>
              <option value="document">Document link</option>
              <option value="content_document">Content document link</option>
            </select>
            <Input name="url" type="url" required placeholder="https://…" />
            <Button type="submit" size="sm">
              Add URL
            </Button>
          </form>
          <form
            action={addEvidenceFileAction}
            className="grid gap-2 sm:grid-cols-[10rem_1fr_auto]"
          >
            <input type="hidden" name="taskId" value={taskId} />
            <select name="type" required className={selectClassName} defaultValue="screenshot">
              <option value="screenshot">Screenshot</option>
              <option value="document">Document file</option>
              <option value="content_document">Content document file</option>
            </select>
            <Input name="file" type="file" required accept="image/*,.pdf,.docx" />
            <Button type="submit" size="sm">
              Upload
            </Button>
          </form>
        </FormPanel>
      ) : status === "approved" || status === "cancelled" ? (
        <p className="mt-3 text-xs text-[var(--text-muted)]">Evidence is locked for this status.</p>
      ) : null}
    </PageSection>
  );
}

function DiscussionBlock({
  taskId,
  comments,
  canComment,
  dependencies,
  otherTasks,
  canUpdate,
}: {
  taskId: string;
  comments: TaskDetailModel["comments"];
  canComment: boolean;
  dependencies: TaskDetailModel["dependencies"];
  otherTasks: TaskOpt[];
  canUpdate: boolean;
}) {
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <PageSection title="Comments" description="Discussion on this task.">
        {comments.length === 0 ? (
          <EmptyState title="No comments" description="Start the thread when you have context to share." />
        ) : (
          <ul className="space-y-3 max-w-xl">
            {comments.map((c) => (
              <li key={c.id} className="border-b border-[var(--border)] pb-3">
                <div className="text-xs text-[var(--text-muted)]">
                  {c.authorName} · <span className="font-mono">{c.createdLabel}</span>
                </div>
                <p className="mt-1 text-sm whitespace-pre-wrap">{c.body}</p>
              </li>
            ))}
          </ul>
        )}
        {canComment ? (
          <FormPanel className="mt-4">
            <form action={addCommentAction} className="flex flex-col gap-2">
              <input type="hidden" name="taskId" value={taskId} />
              <textarea name="body" required className={textareaClassName} placeholder="Write a comment…" />
              <div>
                <Button type="submit" variant="secondary" size="sm">
                  Comment
                </Button>
              </div>
            </form>
          </FormPanel>
        ) : null}
      </PageSection>

      <PageSection title="Dependencies" description="Blocking or related work.">
        {dependencies.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No dependencies.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {dependencies.map((d) => (
              <li key={d.key}>
                Depends on{" "}
                <Link
                  href={`/tasks/${d.dependsOnTaskId}`}
                  className="text-[var(--accent-text)] no-underline hover:underline"
                >
                  {d.dependsOnTitle}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {canUpdate && otherTasks.length > 0 ? (
          <FormPanel className="mt-3">
            <form action={addDependencyAction} className="flex gap-2">
              <input type="hidden" name="taskId" value={taskId} />
              <select name="dependsOnTaskId" required className={cn(selectClassName, "flex-1")}>
                {otherTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} — {t.title}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="secondary" size="sm">
                Add
              </Button>
            </form>
          </FormPanel>
        ) : null}
      </PageSection>
    </div>
  );
}

function RevisionsBlock({
  task,
  flags,
}: {
  task: TaskDetailModel;
  flags: {
    canRequestDeadline: boolean;
    canApproveDeadline: boolean;
    canRequestEstimate: boolean;
    canApproveEstimate: boolean;
    canUpdate: boolean;
  };
}) {
  const showEstimate = flags.canRequestEstimate && task.estimateHours;
  const showDeadline = flags.canRequestDeadline && task.deadlineLabel;

  if (!showEstimate && !showDeadline && !flags.canUpdate) {
    return (
      <EmptyState
        title="No revision tools"
        description="Estimate and deadline changes appear here when available."
      />
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      {showEstimate ? (
        <PageSection title="Estimate revision" description="Request a new hour estimate.">
          <ul className="space-y-2 text-sm mb-3">
            {task.estimateRevisions.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2">
                <span>
                  {humanizeStatus(r.status)}:{" "}
                  <span className="font-mono tabular-nums">{r.newValue}h</span>
                </span>
                {r.status === "requested" && flags.canApproveEstimate ? (
                  <form action={approveEstimateRevisionAction}>
                    <input type="hidden" name="taskId" value={task.id} />
                    <input type="hidden" name="revisionId" value={r.id} />
                    <Button type="submit" size="sm">
                      Approve
                    </Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
          <FormPanel>
            <form action={requestEstimateRevisionAction} className="flex flex-col gap-2">
              <input type="hidden" name="taskId" value={task.id} />
              <Input name="newEstimateHours" required placeholder="Hours" defaultValue="10.00" />
              <select name="reasonCategory" className={selectClassName} defaultValue="other">
                <option value="scope">Scope</option>
                <option value="complexity">Complexity</option>
                <option value="dependency">Dependency</option>
                <option value="other">Other</option>
              </select>
              <Input name="reason" required placeholder="Reason" />
              {flags.canApproveEstimate ? (
                <label className="text-xs flex items-center gap-1.5 text-[var(--text-muted)]">
                  <input type="checkbox" name="autoApprove" className="size-3.5" />
                  Apply immediately
                </label>
              ) : null}
              <div>
                <Button type="submit" variant="secondary" size="sm">
                  Request estimate change
                </Button>
              </div>
            </form>
          </FormPanel>
          {flags.canUpdate ? (
            <FormPanel className="mt-5 pt-4 border-t border-[var(--border)]">
              <div className="text-xs font-medium text-[var(--text-muted)] mb-2">Recurrence</div>
              <form action={setTaskRecurrenceAction} className="flex flex-col gap-2">
                <input type="hidden" name="taskId" value={task.id} />
                <select name="frequency" className={selectClassName} defaultValue="weekly">
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
                <Input name="nextRunAt" type="datetime-local" required />
                <div>
                  <Button type="submit" variant="secondary" size="sm">
                    Schedule recurrence
                  </Button>
                </div>
              </form>
            </FormPanel>
          ) : null}
        </PageSection>
      ) : null}

      {showDeadline ? (
        <PageSection title="Deadline revision" description="Request a new due date.">
          <ul className="space-y-2 text-sm mb-3">
            {task.deadlineRevisions.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2">
                <span>
                  {humanizeStatus(r.status)}:{" "}
                  <span className="font-mono tabular-nums">{r.newValueLabel}</span>
                </span>
                {r.status === "requested" && flags.canApproveDeadline ? (
                  <form action={approveDeadlineRevisionAction}>
                    <input type="hidden" name="taskId" value={task.id} />
                    <input type="hidden" name="revisionId" value={r.id} />
                    <Button type="submit" size="sm">
                      Approve
                    </Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
          <FormPanel>
            <form action={requestDeadlineRevisionAction} className="flex flex-col gap-2">
              <input type="hidden" name="taskId" value={task.id} />
              <Input name="newDeadline" type="datetime-local" required />
              <select name="reasonCategory" className={selectClassName} defaultValue="other">
                <option value="employee">Employee</option>
                <option value="client">Client</option>
                <option value="management">Management</option>
                <option value="dependency">Dependency</option>
                <option value="other">Other</option>
              </select>
              <Input name="reason" required placeholder="Reason" />
              {flags.canApproveDeadline ? (
                <label className="text-xs flex items-center gap-1.5 text-[var(--text-muted)]">
                  <input type="checkbox" name="autoApprove" className="size-3.5" />
                  Apply immediately
                </label>
              ) : null}
              <div>
                <Button type="submit" variant="secondary" size="sm">
                  Request revision
                </Button>
              </div>
            </form>
          </FormPanel>
        </PageSection>
      ) : null}
    </div>
  );
}
