import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";

/**
 * Mirrors worker/index.ts claimNext conditional update:
 * two claimants race; exactly one wins.
 */
async function claim(jobId: string, workerId: string) {
  const updated = await prisma.job.updateMany({
    where: { id: jobId, status: "pending" },
    data: {
      status: "running",
      lockedBy: workerId,
      lockedAt: new Date(),
      attempts: { increment: 1 },
    },
  });
  return updated.count === 1;
}

describe("job claim race", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("allows only one of two concurrent claimants to win", async () => {
    const id = newId();
    await prisma.job.create({
      data: {
        id,
        type: "noop.phase1",
        payload: {},
        dedupeKey: `phase1-claim-${id}`,
        status: "pending",
        runAt: new Date(),
      },
    });

    const [a, b] = await Promise.all([
      claim(id, "worker-a"),
      claim(id, "worker-b"),
    ]);

    expect([a, b].filter(Boolean)).toHaveLength(1);

    const job = await prisma.job.findUniqueOrThrow({ where: { id } });
    expect(job.status).toBe("running");
    expect(job.attempts).toBe(1);
    expect(["worker-a", "worker-b"]).toContain(job.lockedBy);

    await prisma.job.delete({ where: { id } });
  });
});
