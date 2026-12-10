import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-3 gap-y-2",
        className,
      )}
    >
      <div className="min-w-0 max-w-3xl">
        <h1 className="text-[length:var(--text-20)] font-semibold tracking-[var(--tracking-heading)] text-[var(--text)] leading-[var(--leading-tight)] sm:text-[length:var(--text-24)]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1.5 text-sm text-[var(--text-muted)] leading-[var(--leading-normal)] max-w-2xl">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      ) : null}
    </div>
  );
}
