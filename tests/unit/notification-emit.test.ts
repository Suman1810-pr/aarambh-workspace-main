import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";
import {
  drainNotificationOutbox,
  emitNotification,
  markNotificationRead,
  upsertPreference,
} from "@/services/notification/emit";

describe("notification emit + outbox", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("is idempotent under the same dedupeKey and respects preference disable", async () => {
    const user = await prisma.user.findFirst({ where: { email: "rohan@aarambhgrow.local" } });
    expect(user).toBeTruthy();
    const userId = user!.id;
    const dedupeKey = `test.notif:${newId()}`;

    const first = await emitNotification({
      userId,
      type: "task.assigned",
      title: "Test assign",
      link: "/tasks",
      dedupeKey,
    });
    expect(first.created).toBe(true);

    const second = await emitNotification({
      userId,
      type: "task.assigned",
      title: "Test assign again",
      link: "/tasks",
      dedupeKey,
    });
    expect(second.created).toBe(false);
    expect(second.notification.id).toBe(first.notification.id);

    await markNotificationRead(userId, first.notification.id);
    const read = await prisma.notification.findUnique({ where: { id: first.notification.id } });
    expect(read?.readAt).toBeTruthy();

    await upsertPreference(userId, "deadline.approaching", "email", false);
    const dedupe2 = `test.pref:${newId()}`;
    await emitNotification({
      userId,
      type: "deadline.approaching",
      title: "Deadline soon",
      dedupeKey: dedupe2,
      channels: ["in_app", "email"],
    });
    const emailRow = await prisma.notificationOutbox.findUnique({
      where: { dedupeKey: `${dedupe2}:email` },
    });
    expect(emailRow).toBeNull();
    const inApp = await prisma.notificationOutbox.findUnique({
      where: { dedupeKey: `${dedupe2}:in_app` },
    });
    expect(inApp?.status).toBe("delivered");

    const pending = await prisma.notificationOutbox.create({
      data: {
        id: newId(),
        notificationId: first.notification.id,
        channel: "whatsapp",
        status: "pending",
        dedupeKey: `test.drain:${newId()}`,
        payload: {},
      },
    });
    let drained = 0;
    for (;;) {
      const batch = await drainNotificationOutbox(50);
      drained += batch;
      if (batch < 50) break;
    }
    expect(drained).toBeGreaterThanOrEqual(1);
    const after = await prisma.notificationOutbox.findUnique({ where: { id: pending.id } });
    expect(after?.status).toBe("delivered");
  });
});
