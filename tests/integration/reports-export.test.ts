import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { buildReport } from "@/services/reports/build";
import { canAccessReport } from "@/services/reports/catalog";
import type { AuthUser } from "@/lib/permissions/can";
import { workbookToBuffer } from "@/lib/export/excel";
import { tablePdf } from "@/lib/export/pdf";

async function authFor(email: string): Promise<AuthUser> {
  const u = await prisma.user.findFirst({
    where: { email },
    include: { role: true },
  });
  if (!u) throw new Error(`missing ${email}`);
  const leads = u.employeeId
    ? await prisma.departmentLead.findMany({
        where: { employeeId: u.employeeId, effectiveTo: null },
        select: { departmentId: true },
      })
    : [];
  return {
    id: u.id,
    roleKey: u.role.key as AuthUser["roleKey"],
    employeeId: u.employeeId,
    ledDepartmentIds: leads.map((l) => l.departmentId),
  };
}

describe("reports export + permissions", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("export totals match on-screen aggregates for department report", async () => {
    const mgmt = await authFor("anita@aarambhgrow.local");
    const from = new Date(Date.UTC(2020, 0, 1));
    const to = new Date();
    const report = await buildReport(mgmt, "department", { from, to });
    expect(report.totals.completed).toBe(
      report.rows.reduce((s, r) => s + Number(r.completed ?? 0), 0),
    );
    expect(report.totals.open).toBe(
      report.rows.reduce((s, r) => s + Number(r.open ?? 0), 0),
    );

    const xlsx = await workbookToBuffer([
      { name: report.title, columns: report.columns, rows: report.rows },
    ]);
    expect(xlsx.byteLength).toBeGreaterThan(500);
    const pdf = await tablePdf({
      title: report.title,
      columns: report.columns,
      rows: report.rows,
    });
    expect(pdf.byteLength).toBeGreaterThan(200);
  });

  it("blocks employee from management-only performance export access", async () => {
    const emp = await authFor("rohan@aarambhgrow.local");
    expect(canAccessReport(emp, "department")).toBe(false);
    await expect(
      buildReport(emp, "department", {
        from: new Date(Date.UTC(2024, 0, 1)),
        to: new Date(),
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  });
});
