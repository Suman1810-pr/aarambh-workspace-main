import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/generated/prisma/client";
import { newId } from "@/lib/id";
import { round2 } from "@/lib/decimal";

const url = path.resolve(process.cwd(), "prisma/dev.db");
const prisma = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });

describe("Decimal round-trip on SQLite", () => {
  it("stores expectedHours to 2 places", async () => {
    const id = newId();
    const value = round2(8.005);
    await prisma.attendancePolicy.create({
      data: {
        id,
        effectiveFrom: new Date("2099-01-01"),
        startTime: "09:30",
        endTime: "18:00",
        expectedHours: value,
        graceMinutes: 15,
        breakMinutes: 30,
        halfDayThresholdHours: "4.00",
        weekdays: [1, 2, 3, 4, 5, 6],
      },
    });
    const row = await prisma.attendancePolicy.findUniqueOrThrow({ where: { id } });
    expect(String(row.expectedHours)).toBe("8.01");
    await prisma.attendancePolicy.delete({ where: { id } });
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});
