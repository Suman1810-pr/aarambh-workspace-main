"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function ActionToolbar({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function ActionToolbarDivider() {
  return <span className="hidden sm:block w-px self-stretch bg-[var(--border)] mx-1" aria-hidden />;
}

/** Reveal a reason / confirm field only when the user chooses the action. */
export function RevealAction({
  label,
  variant = "secondary",
  danger,
  children,
  className,
}: {
  label: string;
  variant?: "secondary" | "danger" | "default" | "ghost";
  danger?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <Button
        type="button"
        variant={danger ? "danger" : variant}
        size="sm"
        onClick={() => setOpen(true)}
        className={className}
      >
        {label}
      </Button>
    );
  }

  return (
    <div className={cn("flex flex-wrap items-end gap-2 w-full sm:w-auto max-w-xl", className)}>
      <div className="flex-1 min-w-[12rem]">{children}</div>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </div>
  );
}
