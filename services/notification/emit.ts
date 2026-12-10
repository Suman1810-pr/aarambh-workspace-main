import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";

export const NOTIFICATION_CHANNELS = ["in_app", "email", "whatsapp"] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export type EmitNotificationInput = {
  userId: string;
  type: string;
  title: string;
  link?: string | null;
  dedupeKey: string;
  payload?: Record<string, unknown>;
  channels?: NotificationChannel[];
};

/**
 * Create an in-app notification + outbox rows. Idempotent on outbox dedupeKey
 * (and skips creating a duplicate notification when the in_app outbox already exists).
 */
export async function emitNotification(input: EmitNotificationInput) {
  const channels = input.channels ?? [...NOTIFICATION_CHANNELS];
  const inAppKey = `${input.dedupeKey}:in_app`;

  const existing = await prisma.notificationOutbox.findUnique({
    where: { dedupeKey: inAppKey },
    include: { notification: true },
  });
  if (existing) {
    return { notification: existing.notification, created: false as const };
  }

  const prefs = await prisma.notificationPreference.findMany({
    where: {
      userId: input.userId,
      eventType: input.type,
      channel: { in: [...channels] },
    },
  });
  const prefMap = new Map(prefs.map((p) => [p.channel, p.enabled]));

  const notificationId = newId();
  const now = new Date();

  const notification = await prisma.$transaction(async (tx) => {
    const n = await tx.notification.create({
      data: {
        id: notificationId,
        userId: input.userId,
        type: input.type,
        title: input.title.slice(0, 255),
        link: input.link ?? null,
      },
    });

    for (const channel of channels) {
      const enabled = prefMap.get(channel) ?? true;
      if (!enabled) continue;
      const dedupeKey = `${input.dedupeKey}:${channel}`;
      try {
        await tx.notificationOutbox.create({
          data: {
            id: newId(),
            notificationId: n.id,
            channel,
            status: channel === "in_app" ? "delivered" : "pending",
            attempts: channel === "in_app" ? 1 : 0,
            deliveredAt: channel === "in_app" ? now : null,
            dedupeKey,
            payload: (input.payload ?? {}) as object,
          },
        });
      } catch {
        /* unique dedupe — race */
      }
    }
    return n;
  });

  return { notification, created: true as const };
}

export async function emitToEmployeeUser(
  employeeId: string,
  input: Omit<EmitNotificationInput, "userId">,
) {
  const user = await prisma.user.findFirst({
    where: { employeeId, deletedAt: null, status: "active" },
  });
  if (!user) return null;
  return emitNotification({ ...input, userId: user.id });
}

export async function listNotifications(userId: string, opts?: { unreadOnly?: boolean; take?: number }) {
  return prisma.notification.findMany({
    where: {
      userId,
      ...(opts?.unreadOnly ? { readAt: null } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: opts?.take ?? 50,
  });
}

export async function markNotificationRead(userId: string, id: string) {
  const row = await prisma.notification.findFirst({ where: { id, userId } });
  if (!row) return null;
  if (row.readAt) return row;
  return prisma.notification.update({
    where: { id },
    data: { readAt: new Date() },
  });
}

export async function markAllNotificationsRead(userId: string) {
  const res = await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return res.count;
}

export async function listPreferences(userId: string) {
  return prisma.notificationPreference.findMany({
    where: { userId },
    orderBy: [{ eventType: "asc" }, { channel: "asc" }],
  });
}

export async function upsertPreference(
  userId: string,
  eventType: string,
  channel: string,
  enabled: boolean,
) {
  const existing = await prisma.notificationPreference.findUnique({
    where: {
      userId_eventType_channel: { userId, eventType, channel },
    },
  });
  if (existing) {
    return prisma.notificationPreference.update({
      where: { id: existing.id },
      data: { enabled },
    });
  }
  return prisma.notificationPreference.create({
    data: {
      id: newId(),
      userId,
      eventType,
      channel,
      enabled,
    },
  });
}

/** Drain pending email/whatsapp outbox with stub adapters (log + mark delivered). */
export async function drainNotificationOutbox(limit = 50) {
  const pending = await prisma.notificationOutbox.findMany({
    where: { status: "pending", channel: { in: ["email", "whatsapp"] } },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  let delivered = 0;
  for (const row of pending) {
    console.log(
      `[outbox-stub] channel=${row.channel} notification=${row.notificationId} dedupe=${row.dedupeKey}`,
    );
    await prisma.notificationOutbox.update({
      where: { id: row.id },
      data: {
        status: "delivered",
        attempts: { increment: 1 },
        deliveredAt: new Date(),
        lastError: "stub: no-op adapter",
      },
    });
    delivered += 1;
  }
  return delivered;
}
