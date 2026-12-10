import { cn } from "@/lib/utils";

const tones = {
  default: "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)]",
  success: "border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success-fg)]",
  warning: "border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--warning-fg)]",
  danger: "border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-fg)]",
  info: "border-[var(--info-border)] bg-[var(--info-bg)] text-[var(--info-fg)]",
  accent:
    "border-[var(--accent-soft-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]",
} as const;

export function Pill({
  tone = "default",
  className,
  children,
  dot = true,
}: {
  tone?: keyof typeof tones;
  className?: string;
  children: React.ReactNode;
  /** Show status dot before label (default true). */
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 h-6 text-xs font-medium",
        tones[tone],
        className,
      )}
    >
      {dot ? <span className="size-1.5 rounded-full bg-current shrink-0" aria-hidden /> : null}
      {children}
    </span>
  );
}
