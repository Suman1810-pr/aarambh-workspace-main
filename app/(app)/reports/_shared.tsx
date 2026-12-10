import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { buildReport } from "@/services/reports/build";
import {
  canAccessReport,
  parseReportDateParam,
  type ReportKey,
  REPORT_META,
} from "@/services/reports/catalog";
import { ReportFilters } from "@/components/reports/report-filters";
import { ReportTable } from "@/components/reports/report-table";
import { EmptyState } from "@/components/ui/feedback";
import { weekStartMonday, COMPANY_TZ } from "@/lib/time/segments";
import { PageHeader } from "@/components/layout/page-header";

export async function ReportPageShell({
  reportKey,
  searchParams,
}: {
  reportKey: ReportKey;
  searchParams: Promise<{ from?: string; to?: string; month?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const meta = REPORT_META.find((r) => r.key === reportKey)!;

  if (!canAccessReport(user, reportKey)) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader title={meta.title} />
        <EmptyState title="No access" description="This report requires additional permission." />
      </div>
    );
  }

  const sp = await searchParams;
  const now = new Date();
  const defaultFrom = weekStartMonday(now, COMPANY_TZ);
  const defaultTo = new Date(defaultFrom.getTime() + 27 * 86_400_000);
  const from = parseReportDateParam(sp.from, defaultFrom);
  const to = parseReportDateParam(sp.to, defaultTo);
  const month = sp.month || to.toISOString().slice(0, 7);

  const qs = new URLSearchParams();
  qs.set("from", from.toISOString().slice(0, 10));
  qs.set("to", to.toISOString().slice(0, 10));
  qs.set("month", month);

  const report = await buildReport(user, reportKey, { from, to, month });

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={meta.title} description={meta.description} />
      <ReportFilters
        from={from.toISOString().slice(0, 10)}
        to={to.toISOString().slice(0, 10)}
        month={month}
        showMonth={reportKey === "performance" || reportKey === "kpi"}
      />
      <ReportTable
        report={report}
        exportBase={`/api/reports/${reportKey}/export?${qs.toString()}`}
      />
    </div>
  );
}
