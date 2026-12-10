import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { round2 } from "@/lib/decimal";

type Tx = Prisma.TransactionClient;

const COUNTED_SHEET_STATUSES = ["submitted", "approved"] as const;

/** Recompute Task.actualHours from timesheet entries on submitted|approved sheets. */
export async function recomputeTaskActualHours(
  taskId: string | null | undefined,
  tx: Tx = prisma,
) {
  if (!taskId) return;
  const rows = await tx.timesheetEntry.findMany({
    where: {
      taskId,
      timesheet: { status: { in: [...COUNTED_SHEET_STATUSES] } },
    },
    select: { durationHours: true },
  });
  const total = rows.reduce((sum, r) => sum + Number(r.durationHours), 0);
  await tx.task.update({
    where: { id: taskId },
    data: { actualHours: round2(total) },
  });
}

export async function recomputeTasksActualHours(
  taskIds: Iterable<string | null | undefined>,
  tx: Tx = prisma,
) {
  const unique = [...new Set([...taskIds].filter((id): id is string => Boolean(id)))];
  for (const id of unique) {
    await recomputeTaskActualHours(id, tx);
  }
}

export async function getExpectedDailyHours(tx: Tx = prisma): Promise<number> {
  const row = await tx.systemSetting.findUnique({
    where: { key: "timesheet.expectedDailyHours" },
  });
  const v = row?.value;
  if (typeof v === "number" && Number.isFinite(v) && v > 0) return v;
  if (typeof v === "string") {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 8;
}
