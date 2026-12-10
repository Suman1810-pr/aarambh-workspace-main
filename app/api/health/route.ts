import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  let provider = "unknown";
  let configError: string | undefined;
  try {
    provider = env.DATABASE_PROVIDER;
  } catch (err) {
    configError = err instanceof Error ? err.message : "Invalid environment";
  }

  let db = "ok";
  if (configError) {
    db = "error";
  } else {
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      db = "error";
    }
  }

  let worker: { status: string; lastJobAt: string | null } = {
    status: "unknown",
    lastJobAt: null,
  };
  if (!configError) {
    try {
      const latest = await prisma.job.findFirst({
        where: { status: { in: ["done", "running"] } },
        orderBy: { updatedAt: "desc" },
        select: { updatedAt: true, status: true },
      });
      const lastJobAt = latest?.updatedAt?.toISOString() ?? null;
      const ageMs = latest ? Date.now() - latest.updatedAt.getTime() : null;
      // Informational only — do not fail health solely on quiet workers
      worker = {
        status:
          ageMs == null
            ? "idle"
            : ageMs < 2 * 60 * 60 * 1000
              ? "recent"
              : "stale",
        lastJobAt,
      };
    } catch {
      worker = { status: "error", lastJobAt: null };
    }
  }

  const status = db === "ok" ? "ok" : "degraded";
  return NextResponse.json(
    {
      status,
      db,
      worker,
      provider,
      ...(configError ? { configError } : {}),
      time: new Date().toISOString(),
    },
    { status: status === "ok" ? 200 : 503 },
  );
}
