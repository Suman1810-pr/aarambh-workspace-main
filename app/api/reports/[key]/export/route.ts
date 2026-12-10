import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { buildReport } from "@/services/reports/build";
import {
  canAccessReport,
  parseReportDateParam,
  REPORT_KEYS,
  type ReportKey,
} from "@/services/reports/catalog";
import { workbookToBuffer } from "@/lib/export/excel";
import { tablePdf } from "@/lib/export/pdf";
import { weekStartMonday, COMPANY_TZ } from "@/lib/time/segments";

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ key: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { key } = await ctx.params;
  if (!REPORT_KEYS.includes(key as ReportKey)) {
    return NextResponse.json({ error: "unknown report" }, { status: 404 });
  }
  const reportKey = key as ReportKey;
  if (!canAccessReport(user, reportKey)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const url = req.nextUrl;
  const format = url.searchParams.get("format") === "pdf" ? "pdf" : "xlsx";
  const now = new Date();
  const defaultFrom = weekStartMonday(now, COMPANY_TZ);
  const defaultTo = new Date(defaultFrom.getTime() + 27 * 86_400_000);
  const from = parseReportDateParam(url.searchParams.get("from"), defaultFrom);
  const to = parseReportDateParam(url.searchParams.get("to"), defaultTo);
  const month = url.searchParams.get("month") || to.toISOString().slice(0, 7);

  const report = await buildReport(user, reportKey, { from, to, month });

  if (format === "pdf") {
    const buf = await tablePdf({
      title: report.title,
      subtitle: `${from.toISOString().slice(0, 10)} → ${to.toISOString().slice(0, 10)}`,
      columns: report.columns,
      rows: report.rows,
    });
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${reportKey}.pdf"`,
      },
    });
  }

  const buf = await workbookToBuffer([
    { name: report.title, columns: report.columns, rows: report.rows },
  ]);
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${reportKey}.xlsx"`,
    },
  });
}
