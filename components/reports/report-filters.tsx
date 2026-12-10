import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

export function ReportFilters({
  from,
  to,
  month,
  showMonth,
}: {
  from: string;
  to: string;
  month?: string;
  showMonth?: boolean;
}) {
  return (
    <Card elevated>
      <CardHeader>
        <span className="text-sm font-semibold tracking-tight">Filters</span>
      </CardHeader>
      <CardBody>
        <form method="get" className="flex flex-wrap gap-3 items-end">
          <label className="grid gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            From
            <Input name="from" type="date" defaultValue={from} />
          </label>
          <label className="grid gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            To
            <Input name="to" type="date" defaultValue={to} />
          </label>
          {showMonth ? (
            <label className="grid gap-1.5 text-xs font-medium text-[var(--text-muted)]">
              Month
              <Input name="month" type="month" defaultValue={month} />
            </label>
          ) : null}
          <Button type="submit">Apply</Button>
        </form>
      </CardBody>
    </Card>
  );
}
