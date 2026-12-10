import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { prisma } from "@/lib/prisma";
import { appraisalPdf } from "@/lib/export/pdf";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const appraisal = await prisma.monthlyAppraisal.findUnique({
    where: { id },
    include: {
      employee: true,
      evaluation: { include: { components: { include: { kpiDefinition: true } } } },
      feedback: true,
    },
  });
  if (!appraisal) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const liveOk = can(user, "kpi:read_live") || can(user, "appraisal:calculate");
  const isPublished = ["published", "acknowledged"].includes(appraisal.status);
  const publishedOk =
    isPublished &&
    can(user, "appraisal:read_published", {
      ownerEmployeeId: appraisal.employeeId,
    });

  if (!publishedOk && !(liveOk && appraisal.status !== "collecting_data")) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const lines =
    appraisal.evaluation?.components.map((c) => ({
      label: c.kpiDefinition.name,
      value:
        c.normalisedScore != null
          ? `${Number(c.normalisedScore).toFixed(2)} (w ${Number(c.weight)})`
          : c.state,
    })) ?? [];

  const buf = await appraisalPdf({
    title: "Monthly appraisal",
    employeeName: appraisal.employee.fullName,
    periodMonth: appraisal.periodMonth,
    status: appraisal.status,
    score: appraisal.finalScore != null ? Number(appraisal.finalScore) : null,
    grade: appraisal.grade,
    lines,
  });

  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="appraisal-${appraisal.periodMonth}.pdf"`,
    },
  });
}
