import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";
import { withAudit } from "@/lib/audit";
import { can, type AuthUser } from "@/lib/permissions/can";
import { AppError, forbidden, notFound } from "@/lib/errors";
import { canTransitionTask } from "@/lib/work/transitions";
import { env } from "@/lib/env";
import {
  isEvidenceType,
  isFileEvidenceType,
  isUrlEvidenceType,
  type EvidenceType,
} from "@/lib/quality/evidence-types";
import {
  assertExtensionMatches,
  detectMimeFromBuffer,
  sha256Hex,
} from "@/lib/files/magic";
import { hardenUploadBuffer } from "@/lib/files/reencode";
import { readUploadedFile, saveUploadedFile } from "@/lib/files/storage";

async function loadTaskForSubmit(taskId: string) {
  return prisma.task.findFirst({
    where: { id: taskId, deletedAt: null },
    include: {
      assignments: { where: { unassignedAt: null } },
      checklistItems: true,
      dependencies: { include: { dependsOn: true } },
      evidenceItems: true,
      qualityReviews: { select: { cycleNo: true } },
      project: { include: { members: { where: { leftOn: null } } } },
    },
  });
}

function nextEvidenceCycleNo(task: {
  qualityReviews: { cycleNo: number }[];
  status: string;
}): number {
  const maxReview = task.qualityReviews.reduce((m, r) => Math.max(m, r.cycleNo), 0);
  // After rework, next evidence belongs to the upcoming cycle.
  if (task.status === "rework_required") return maxReview + 1;
  return Math.max(1, maxReview || 1);
}

async function assertCanUpload(user: AuthUser, taskId: string) {
  if (!user.employeeId) {
    throw new AppError("NO_EMPLOYEE", "Employee profile required", 400);
  }
  const task = await loadTaskForSubmit(taskId);
  if (!task) throw notFound();
  const isAssignee = task.assignments.some((a) => a.employeeId === user.employeeId);
  if (
    !can(user, "evidence:upload", {
      isAssignee,
      ownerEmployeeId: user.employeeId,
      isSelf: true,
    }) ||
    !isAssignee
  ) {
    throw forbidden();
  }
  if (!["in_progress", "rework_required"].includes(task.status)) {
    throw new AppError("INVALID_STATUS", "Evidence can only be added while working", 400);
  }
  return task;
}

export async function addEvidenceUrl(
  user: AuthUser,
  input: { taskId: string; url: string; type: EvidenceType },
) {
  const task = await assertCanUpload(user, input.taskId);
  if (!isEvidenceType(input.type)) {
    throw new AppError("INVALID_TYPE", "Unknown evidence type", 400);
  }
  if (!isUrlEvidenceType(input.type) && input.type !== "document" && input.type !== "content_document") {
    // Allow URL for document types as links to hosted docs; screenshots should prefer file.
    if (input.type === "screenshot") {
      throw new AppError("TYPE_REQUIRES_FILE", "Screenshots should be uploaded as files", 400);
    }
  }
  const url = input.url.trim();
  if (!url) throw new AppError("URL_REQUIRED", "Evidence URL required", 400);
  try {
    new URL(url);
  } catch {
    throw new AppError("URL_REQUIRED", "Evidence URL is invalid", 400);
  }

  const cycleNo = nextEvidenceCycleNo(task);
  const id = newId();
  await withAudit(
    {
      actorUserId: user.id,
      action: "evidence.add",
      entityType: "EvidenceItem",
      entityId: id,
      after: { taskId: task.id, url, type: input.type, cycleNo },
    },
    async (tx) => {
      await tx.evidenceItem.create({
        data: {
          id,
          taskId: task.id,
          cycleNo,
          type: input.type,
          url,
          addedById: user.employeeId!,
        },
      });
      await tx.taskActivity.create({
        data: {
          id: newId(),
          taskId: task.id,
          actorId: user.employeeId!,
          type: "evidence_added",
          data: { evidenceId: id, url, type: input.type, cycleNo },
        },
      });
    },
  );
  return prisma.evidenceItem.findUniqueOrThrow({ where: { id } });
}

export async function addEvidenceFile(
  user: AuthUser,
  input: {
    taskId: string;
    type: EvidenceType;
    originalName: string;
    bytes: Buffer;
  },
) {
  const task = await assertCanUpload(user, input.taskId);
  if (!isEvidenceType(input.type) || !isFileEvidenceType(input.type)) {
    throw new AppError("INVALID_TYPE", "This evidence type requires a file upload", 400);
  }

  const maxBytes = env.MAX_UPLOAD_MB * 1024 * 1024;
  if (input.bytes.length > maxBytes) {
    throw new AppError("FILE_TOO_LARGE", `Max upload is ${env.MAX_UPLOAD_MB} MB`, 400);
  }

  const detected = detectMimeFromBuffer(input.bytes);
  assertExtensionMatches(input.originalName, detected);
  if (input.type === "screenshot" && detected.kind !== "image") {
    throw new AppError("INVALID_FILE", "Screenshot evidence must be an image", 400);
  }

  const hardened = await hardenUploadBuffer(input.bytes);
  const cycleNo = nextEvidenceCycleNo(task);
  const fileId = newId();
  const evidenceId = newId();
  const storageKey = `evidence/${fileId}.${hardened.extension}`;

  await withAudit(
    {
      actorUserId: user.id,
      action: "evidence.add_file",
      entityType: "EvidenceItem",
      entityId: evidenceId,
      after: { taskId: task.id, type: input.type, storageKey, cycleNo },
    },
    async (tx) => {
      await tx.fileAsset.create({
        data: {
          id: fileId,
          storageKey,
          originalName: input.originalName.slice(0, 255),
          mimeType: hardened.mimeType,
          sizeBytes: hardened.buffer.length,
          sha256: sha256Hex(hardened.buffer),
          ownerType: "EvidenceItem",
          ownerId: evidenceId,
          uploadedById: user.id,
        },
      });
      await saveUploadedFile(fileId, storageKey, hardened.buffer, tx);
      await tx.evidenceItem.create({
        data: {
          id: evidenceId,
          taskId: task.id,
          cycleNo,
          type: input.type,
          fileAssetId: fileId,
          addedById: user.employeeId!,
        },
      });
      await tx.taskActivity.create({
        data: {
          id: newId(),
          taskId: task.id,
          actorId: user.employeeId!,
          type: "evidence_added",
          data: { evidenceId, type: input.type, fileAssetId: fileId, cycleNo },
        },
      });
    },
  );

  return prisma.evidenceItem.findUniqueOrThrow({
    where: { id: evidenceId },
    include: { fileAsset: true },
  });
}

/** Authenticated evidence file access — IDOR returns notFound. */
export async function getEvidenceFileForDownload(user: AuthUser, evidenceId: string) {
  const item = await prisma.evidenceItem.findUnique({
    where: { id: evidenceId },
    include: {
      fileAsset: true,
      task: {
        include: {
          assignments: { where: { unassignedAt: null } },
          project: { include: { members: { where: { leftOn: null } } } },
          department: true,
        },
      },
    },
  });
  if (!item?.fileAsset) throw notFound();

  const task = item.task;
  const isAssignee = task.assignments.some((a) => a.employeeId === user.employeeId);
  const isCreator = Boolean(user.employeeId && task.creatorId === user.employeeId);
  const canReview = can(user, "quality:review", { departmentId: task.departmentId });
  // Evidence files: assignees/creators or reviewers — not every project member (IDOR hardening).
  if (!isAssignee && !isCreator && !canReview) throw notFound();

  const bytes = await readUploadedFile(item.fileAsset.id, item.fileAsset.storageKey);
  return {
    bytes,
    mimeType: item.fileAsset.mimeType,
    originalName: item.fileAsset.originalName,
  };
}

export async function submitForReview(user: AuthUser, taskId: string, expectedVersion: number) {
  if (!user.employeeId) {
    throw new AppError("NO_EMPLOYEE", "Employee profile required", 400);
  }
  const task = await loadTaskForSubmit(taskId);
  if (!task) throw notFound();
  const isAssignee = task.assignments.some((a) => a.employeeId === user.employeeId);
  if (
    !can(user, "task:submit", { isAssignee, ownerEmployeeId: user.employeeId, isSelf: true }) ||
    !isAssignee
  ) {
    throw forbidden();
  }
  if (!canTransitionTask(task.status, "submitted_for_review")) {
    throw new AppError("INVALID_TRANSITION", `Cannot submit from ${task.status}`, 400);
  }
  if (task.version !== expectedVersion) {
    throw new AppError("VERSION_CONFLICT", "Task was updated elsewhere", 409);
  }

  const cycleNo = nextEvidenceCycleNo(task);
  const cycleEvidence = task.evidenceItems.filter((e) => e.cycleNo === cycleNo);
  // Also accept any evidence if first submit and cycle buckets are messy
  const evidenceOk =
    cycleEvidence.length >= 1 ||
    (task.qualityReviews.length === 0 && task.evidenceItems.length >= 1);
  if (!evidenceOk) {
    throw new AppError("EVIDENCE_REQUIRED", "Add at least one evidence item before submit", 400);
  }
  const incomplete = task.checklistItems.filter((c) => c.isMandatory && !c.isDone);
  if (incomplete.length) {
    throw new AppError("CHECKLIST_INCOMPLETE", "Complete all mandatory checklist items", 400);
  }
  const unfinishedDeps = task.dependencies.filter(
    (d) => d.dependsOn.status !== "approved" && d.dependsOn.status !== "cancelled",
  );
  if (unfinishedDeps.length) {
    throw new AppError("DEPENDENCY_OPEN", "Finish dependency tasks before submit", 400);
  }
  const openTimer = await prisma.timerSession.findFirst({
    where: {
      taskId,
      status: { in: ["running", "paused"] },
      activeSlot: { not: null },
    },
  });
  if (openTimer) {
    throw new AppError("TIMER_RUNNING", "Stop the timer on this task before submit", 409);
  }

  const wasRework = task.status === "rework_required";

  await withAudit(
    {
      actorUserId: user.id,
      action: "task.submit_for_review",
      entityType: "Task",
      entityId: taskId,
      before: { status: task.status },
      after: { status: "submitted_for_review" },
    },
    async (tx) => {
      await tx.task.update({
        where: { id: taskId },
        data: {
          status: "submitted_for_review",
          firstSubmittedAt: task.firstSubmittedAt ?? new Date(),
          version: { increment: 1 },
        },
      });
      if (wasRework) {
        const openRework = await tx.reworkRecord.findFirst({
          where: { taskId, resubmittedAt: null },
          orderBy: { requestedAt: "desc" },
        });
        if (openRework) {
          await tx.reworkRecord.update({
            where: { id: openRework.id },
            data: { resubmittedAt: new Date() },
          });
        }
      }
      await tx.taskActivity.create({
        data: {
          id: newId(),
          taskId,
          actorId: user.employeeId!,
          type: "submitted_for_review",
          data: { cycleNo },
        },
      });
    },
  );

  return prisma.task.findUniqueOrThrow({
    where: { id: taskId },
    include: { evidenceItems: true, checklistItems: true, assignments: true },
  });
}
