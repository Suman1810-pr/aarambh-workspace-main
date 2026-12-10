import { cn } from "@/lib/utils";

/** Narrow readable form column — avoids full-bleed inputs on wide canvases. */
export function FormPanel({
  children,
  className,
  width = "md",
}: {
  children: React.ReactNode;
  className?: string;
  width?: "sm" | "md" | "lg";
}) {
  const max =
    width === "sm" ? "max-w-sm" : width === "lg" ? "max-w-2xl" : "max-w-xl";
  return <div className={cn("w-full", max, className)}>{children}</div>;
}

export function PageSection({
  title,
  description,
  actions,
  children,
  className,
  bordered = true,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bordered?: boolean;
}) {
  return (
    <section className={cn("space-y-3", className)}>
      {title || description || actions ? (
        <div
          className={cn(
            "flex flex-wrap items-start justify-between gap-2",
            bordered && "pb-2 border-b border-[var(--border)]",
          )}
        >
          <div className="min-w-0">
            {title ? (
              <h2 className="text-sm font-semibold text-[var(--text)] tracking-tight">
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function MetaGrid({
  items,
  className,
}: {
  items: { label: string; value: React.ReactNode; mono?: boolean }[];
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "grid gap-x-6 gap-y-3 sm:grid-cols-2 text-sm",
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-xs text-[var(--text-muted)]">{item.label}</dt>
          <dd
            className={cn(
              "mt-0.5 text-[var(--text)]",
              item.mono && "font-mono tabular-nums text-[13px]",
            )}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export const selectClassName =
  "h-9 w-full rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-0)] px-2.5 text-sm text-[var(--text)] transition-[border-color,box-shadow] duration-[var(--dur-fast)] hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:border-[var(--text)]";

export const textareaClassName =
  "min-h-20 w-full rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-0)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] transition-[border-color,box-shadow] duration-[var(--dur-fast)] hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:border-[var(--text)]";
