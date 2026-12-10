import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";
import { Prisma } from "@/generated/prisma/client";

type AuditInput = {
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
};

/**
 * Runs a mutating callback inside a transaction and appends an audit row
 * in the same transaction. There is no update/delete path for AuditLog.
 */
export async function withAudit<T>(
  input: AuditInput,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    const result = await fn(tx);
    await tx.auditLog.create({
      data: {
        id: newId(),
        actorUserId: input.actorUserId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        before: (input.before ?? undefined) as Prisma.InputJsonValue | undefined,
        after: (input.after ?? undefined) as Prisma.InputJsonValue | undefined,
        requestId: input.requestId ?? undefined,
        ipAddress: input.ipAddress ?? undefined,
      },
    });
    return result;
  });
}
