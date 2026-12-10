import { Card, CardBody, CardHeader } from "@/components/ui/card";
import type { BuiltReport } from "@/services/reports/build";

export function ReportTable({
  report,
  exportBase,
}: {
  report: BuiltReport;
  exportBase: string;
}) {
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={`${exportBase}?format=xlsx`}
          className="inline-flex h-9 items-center rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-1)] px-3.5 text-xs font-medium no-underline text-[var(--text)] shadow-[var(--shadow-1)] hover:bg-[var(--surface-2)]"
        >
          Export Excel
        </a>
        <a
          href={`${exportBase}?format=pdf`}
          className="inline-flex h-9 items-center rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-1)] px-3.5 text-xs font-medium no-underline text-[var(--text)] shadow-[var(--shadow-1)] hover:bg-[var(--surface-2)]"
        >
          Export PDF
        </a>
        <div className="ml-auto flex flex-wrap gap-3 text-xs text-[var(--text-muted)] font-mono">
          {Object.entries(report.totals).map(([k, v]) => (
            <span key={k}>
              {k}: {typeof v === "number" ? Number(v.toFixed(2)) : v}
            </span>
          ))}
        </div>
      </div>
      <Card elevated>
        <CardHeader>
          <span className="text-sm font-semibold tracking-tight">{report.title}</span>
        </CardHeader>
        <CardBody className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-[var(--text-muted)] border-b border-[var(--border)] bg-[var(--surface-2)]">
                {report.columns.map((c) => (
                  <th key={c.key} className="py-2.5 px-4 font-medium">
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={report.columns.length}
                    className="py-8 px-4 text-[var(--text-muted)]"
                  >
                    No rows for this filter window.
                  </td>
                </tr>
              ) : (
                report.rows.map((row, i) => (
                  <tr
                    key={i}
                    className="border-b border-[var(--border)]/60 hover:bg-[var(--surface-2)]/60 transition-colors"
                  >
                    {report.columns.map((c) => (
                      <td key={c.key} className="py-2.5 px-4 font-mono text-xs">
                        {row[c.key] == null ? "—" : String(row[c.key])}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardBody>
      </Card>
    </div>
  );
}
