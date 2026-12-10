/**
 * Background job worker. Claims jobs with a conditional update.
 */
import "dotenv/config";
import path from "node:path";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../generated/prisma/client";
import { newId } from "../lib/id";
import { createWorkerHandlers } from "../services/worker/jobs";
import { mariaPoolConfig } from "../lib/prisma-mariadb";

const provider = process.env.DATABASE_PROVIDER || "sqlite";
const databaseUrl = process.env.DATABASE_URL || "file:./prisma/dev.db";

function createPrisma() {
  if (provider === "sqlite") {
    const url = databaseUrl.startsWith("file:")
      ? path.resolve(process.cwd(), databaseUrl.replace(/^file:/, ""))
      : databaseUrl;
    return new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
  }
  return new PrismaClient({ adapter: new PrismaMariaDb(mariaPoolConfig(databaseUrl)) });
}

const prisma = createPrisma();
const workerId = `worker-${process.pid}-${newId().slice(-6)}`;
const handlers = createWorkerHandlers(prisma, workerId);
const POLL_MS = 5_000;
const FORGOTTEN_EVERY_MS = 10 * 60 * 1000;
const HOURLY_MS = 60 * 60 * 1000;
const OUTBOX_EVERY_MS = 60 * 1000;
const DAILY_MS = 24 * 60 * 60 * 1000;
let lastForgottenAt = 0;
let lastDeadlineAt = 0;
let lastOutboxAt = 0;
let lastAppraisalAt = 0;
let lastMonthEndAt = 0;

async function loop() {
  console.log(`[${workerId}] started (${provider})`);
  for (;;) {
    try {
      const now = Date.now();
      if (now - lastForgottenAt >= FORGOTTEN_EVERY_MS) {
        lastForgottenAt = now;
        await handlers.enqueueJob(
          "forgotten_timers",
          `forgotten-timers:${new Date().toISOString().slice(0, 16)}`,
        );
      }
      if (now - lastDeadlineAt >= HOURLY_MS) {
        lastDeadlineAt = now;
        const bucket = new Date().toISOString().slice(0, 13);
        await handlers.enqueueJob("deadline_reminders", `deadline_reminders:${bucket}`);
        await handlers.enqueueJob("overdue_alerts", `overdue_alerts:${bucket}`);
      }
      if (now - lastOutboxAt >= OUTBOX_EVERY_MS) {
        lastOutboxAt = now;
        await handlers.enqueueJob(
          "notification_outbox",
          `notification_outbox:${new Date().toISOString().slice(0, 16)}`,
        );
      }
      if (now - lastAppraisalAt >= DAILY_MS) {
        lastAppraisalAt = now;
        await handlers.enqueueJob(
          "appraisal_pending",
          `appraisal_pending:${new Date().toISOString().slice(0, 10)}`,
        );
      }
      if (now - lastMonthEndAt >= DAILY_MS) {
        lastMonthEndAt = now;
        await handlers.enqueueJob(
          "month_end_snapshot",
          `month_end_snapshot:${new Date().toISOString().slice(0, 10)}`,
        );
      }
      const job = await handlers.claimNext();
      if (job) await handlers.handle(job);
    } catch (err) {
      console.error(`[${workerId}] error`, err);
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

loop();
