import { cn } from "@/lib/utils";

export type StatusStripItem = {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
};

export function StatusStrip({
  items,
  leading,
  trailing,
  className,
  sticky = true,
}: {
  items: StatusStripItem[];
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  className?: string;
  sticky?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface-1)] px-4 py-2.5",
        sticky && "md:sticky md:top-[calc(var(--topbar-height)+0.5rem)] md:z-[calc(var(--z-sticky)-1)]",
        className,
      )}
    >
      {leading ? <div className="shrink-0">{leading}</div> : null}
      <dl className="flex flex-wrap items-center gap-x-5 gap-y-2 min-w-0 flex-1">
        {items.map((item) => (
          <div key={item.label} className="min-w-0">
            <dt className="text-[10px] font-medium uppercase tracking-wide text-[var(--text-subtle)]">
              {item.label}
            </dt>
            <dd
              className={cn(
                "mt-0.5 text-sm text-[var(--text)] truncate max-w-[14rem]",
                item.mono && "font-mono tabular-nums text-[13px]",
              )}
            >
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
      {trailing ? <div className="shrink-0 ml-auto">{trailing}</div> : null}
    </div>
  );
}
