import { cn } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";

export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: { href: string; label: string };
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-[var(--radius-card)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-1)] px-6 py-12 text-center shadow-[var(--shadow-1)]",
        className,
      )}
    >
      <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
      {description ? (
        <p className="mt-1.5 text-sm text-[var(--text-muted)] max-w-sm mx-auto leading-relaxed">
          {description}
        </p>
      ) : null}
      {action ? (
        <div className="mt-5">
          <ButtonLink href={action.href}>{action.label}</ButtonLink>
        </div>
      ) : null}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  message,
  requestId,
  onRetry,
  className,
}: {
  title?: string;
  message?: string;
  requestId?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "rounded-[var(--radius-card)] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-6 py-8 text-center shadow-[var(--shadow-1)]",
        className,
      )}
    >
      <h3 className="text-sm font-semibold text-[var(--danger-fg)]">{title}</h3>
      {message ? (
        <p className="mt-1.5 text-sm text-[var(--danger-fg)]/90">{message}</p>
      ) : null}
      {requestId ? (
        <p className="mt-2 font-mono text-xs text-[var(--text-muted)]">Request ID: {requestId}</p>
      ) : null}
      {onRetry ? (
        <div className="mt-4">
          <Button type="button" variant="secondary" onClick={onRetry}>
            Retry
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function DeniedState({
  title = "You do not have access",
  description = "This resource is outside your permission scope.",
  className,
}: {
  title?: string;
  description?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-[var(--radius-card)] border border-[var(--warning-border)] bg-[var(--warning-bg)] px-6 py-8 text-center shadow-[var(--shadow-1)]",
        className,
      )}
    >
      <h3 className="text-sm font-semibold text-[var(--warning-fg)]">{title}</h3>
      <p className="mt-1.5 text-sm text-[var(--warning-fg)]/90 max-w-sm mx-auto">{description}</p>
    </div>
  );
}
