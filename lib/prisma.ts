import path from "node:path";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/lib/env";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaCtor?: typeof PrismaClient;
};

function isCurrentClient(client: PrismaClient | undefined): boolean {
  if (!client) return false;
  if (globalForPrisma.prismaCtor !== PrismaClient) return false;
  const rdm = (
    client as unknown as {
      _runtimeDataModel?: { models?: { Task?: { fields?: Array<{ name: string }> } } };
    }
  )._runtimeDataModel;
  return Boolean(rdm?.models?.Task?.fields?.some((f) => f.name === "createdByUser"));
}

function parseMariaSsl(url: URL): boolean | { rejectUnauthorized: boolean } | undefined {
  const sslParam = url.searchParams.get("ssl");
  const sslAccept = url.searchParams.get("sslaccept");
  const sslMode = (url.searchParams.get("ssl-mode") ?? url.searchParams.get("sslmode"))?.toUpperCase();

  if (sslParam) {
    const lowered = sslParam.toLowerCase();
    if (lowered === "false" || lowered === "0") return undefined;
    if (lowered === "true" || lowered === "1") return { rejectUnauthorized: true };
    if (lowered.startsWith("{")) {
      try {
        return JSON.parse(sslParam) as { rejectUnauthorized: boolean };
      } catch {
        return { rejectUnauthorized: true };
      }
    }
  }

  if (sslAccept === "accept_invalid_certs" || sslMode === "PREFERRED") {
    return { rejectUnauthorized: false };
  }
  if (
    sslAccept === "strict" ||
    sslMode === "REQUIRED" ||
    sslMode === "VERIFY_CA" ||
    sslMode === "VERIFY_IDENTITY" ||
    sslMode === "REQUIRE" ||
    sslMode === "VERIFY-CA" ||
    sslMode === "VERIFY-FULL"
  ) {
    return { rejectUnauthorized: true };
  }
  if (sslMode === "DISABLED" || sslMode === "DISABLE") {
    return undefined;
  }
  return undefined;
}

function mariaPoolConfig(databaseUrl: string) {
  const url = new URL(databaseUrl);
  const envLimit = Number(process.env.DB_CONNECTION_LIMIT);
  const isVercel = process.env.VERCEL === "1" || process.env.VERCEL === "true";
  const connectionLimit =
    Number.isFinite(envLimit) && envLimit > 0 ? envLimit : isVercel ? 2 : 5;
  const ssl = parseMariaSsl(url);

  return {
    host: url.hostname || "127.0.0.1",
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, "") || undefined,
    /** Keep pool small on serverless (Vercel) and leave room for worker/scripts. */
    connectionLimit,
    /** Fail fast instead of hanging ~10s then 500ing on a dead pool. */
    acquireTimeout: 8_000,
    connectTimeout: 5_000,
    /** Seconds; recycle idle connections before the server drops them. */
    idleTimeout: 60,
    allowPublicKeyRetrieval: true,
    ...(ssl !== undefined ? { ssl } : {}),
  };
}

function createClient(): PrismaClient {
  if (env.DATABASE_PROVIDER === "sqlite") {
    // Dynamic require keeps the native module optional on the production server.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PrismaBetterSqlite3 } = require("@prisma/adapter-better-sqlite3") as typeof import("@prisma/adapter-better-sqlite3");
    const url = env.DATABASE_URL.startsWith("file:")
      ? path.resolve(/* turbopackIgnore: true */ process.cwd(), env.DATABASE_URL.replace(/^file:/, ""))
      : env.DATABASE_URL;
    const adapter = new PrismaBetterSqlite3({ url });
    return new PrismaClient({ adapter });
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PrismaMariaDb } = require("@prisma/adapter-mariadb") as typeof import("@prisma/adapter-mariadb");
  const adapter = new PrismaMariaDb(mariaPoolConfig(env.DATABASE_URL));
  return new PrismaClient({ adapter });
}

function getPrisma(): PrismaClient {
  const previous = globalForPrisma.prisma;
  if (previous && isCurrentClient(previous)) {
    return previous;
  }
  const client = createClient();
  if (previous && previous !== client) {
    void previous.$disconnect().catch(() => undefined);
  }
  globalForPrisma.prisma = client;
  globalForPrisma.prismaCtor = PrismaClient;
  return client;
}

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrisma();
    const val = Reflect.get(client, prop);
    return typeof val === "function" ? val.bind(client) : val;
  },
});
