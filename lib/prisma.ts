import path from "node:path";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/lib/env";
import { mariaPoolConfig } from "@/lib/prisma-mariadb";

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
