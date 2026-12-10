import Link from "next/link";
import { cn } from "@/lib/utils";
import { Card, CardBody } from "@/components/ui/card";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function MetricCard({
  icon: Icon,
  label,
  value,
  supporting,
  delta,
  spark,
  href,
  className,
  loading,
  empty,
}: {
  icon: LucideIcon;
  label: string;
  value?: string | number | null;
  supporting?: string;
  /** Comparison indicator, e.g. "+12% vs last week" */
  delta?: ReactNode;
  /** Optional sparkline or mini chart */
  spark?: ReactNode;
  href?: string;
  className?: string;
  loading?: boolean;
  empty?: boolean;
}) {
  const body = (
    <CardBody className="flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="grid place-items-center size-9 rounded-[var(--radius-control)] bg-[var(--surface-2)] text-[var(--text-muted)] shrink-0"
            aria-hidden
          >
            <Icon className="size-4" strokeWidth={1.5} />
          </span>
          <span className="text-xs font-medium text-[var(--text-muted)] truncate">
            {label}
          </span>
        </div>
        {spark ? <div className="shrink-0 opacity-90">{spark}</div> : null}
      </div>
      {loading ? (
        <div className="h-8 w-20 rounded-md bg-[var(--surface-2)] animate-pulse" />
      ) : empty || value === null || value === undefined ? (
        <div className="text-sm text-[var(--text-muted)]">No data</div>
      ) : (
        <div className="font-semibold text-[length:var(--text-24)] tracking-[var(--tracking-heading)] tabular-nums text-[var(--text)] leading-none">
          {value}
        </div>
      )}
      {delta ? (
        <div className="text-xs font-medium text-[var(--text-muted)]">{delta}</div>
      ) : null}
      {supporting ? (
        <p className="text-xs text-[var(--text-subtle)] leading-snug">{supporting}</p>
      ) : null}
    </CardBody>
  );

  if (href) {
    return (
      <Card
        elevated
        className={cn(
          "overflow-hidden transition-[box-shadow,border-color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-2)]",
          className,
        )}
      >
        <Link href={href} className="block no-underline text-inherit hover:no-underline hover:text-inherit">
          {body}
        </Link>
      </Card>
    );
  }

  return (
    <Card elevated className={cn("overflow-hidden", className)}>
      {body}
    </Card>
  );
}
