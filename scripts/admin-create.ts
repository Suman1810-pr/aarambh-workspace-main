import "dotenv/config";
import path from "node:path";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../generated/prisma/client";
import { hashPassword } from "../lib/auth/password";
import { newId } from "../lib/id";
import { mariaPoolConfig } from "../lib/prisma-mariadb";

const email = (process.argv[2] || "").trim().toLowerCase();
const password = process.argv[3] || "";
if (!email || password.length < 8) {
  console.error("Usage: npm run admin:create -- <email> <password>");
  process.exit(1);
}

const provider = process.env.DATABASE_PROVIDER || "sqlite";
const databaseUrl = process.env.DATABASE_URL || "file:./prisma/dev.db";
const prisma =
  provider === "sqlite"
    ? new PrismaClient({
        adapter: new PrismaBetterSqlite3({
          url: databaseUrl.startsWith("file:")
            ? path.resolve(process.cwd(), databaseUrl.replace(/^file:/, ""))
            : databaseUrl,
        }),
      })
    : new PrismaClient({ adapter: new PrismaMariaDb(mariaPoolConfig(databaseUrl)) });

async function main() {
  const role = await prisma.role.findUnique({ where: { key: "super_admin" } });
  if (!role) {
    throw new Error("super_admin role missing. Run the seed or migrations first.");
  }
  const passwordHash = await hashPassword(password);
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: { passwordHash, roleId: role.id, status: "active", mustChangePassword: true },
    });
    console.log(`Updated Super Admin ${email} (mustChangePassword=true)`);
  } else {
    await prisma.user.create({
      data: {
        id: newId(),
        email,
        passwordHash,
        roleId: role.id,
        status: "active",
        mustChangePassword: true,
      },
    });
    console.log(`Created Super Admin ${email} (must change password on first login)`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
