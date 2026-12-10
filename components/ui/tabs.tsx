"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

export function Tabs({
  items,
  defaultValue,
  className,
}: {
  items: { value: string; label: string; content: React.ReactNode; disabled?: boolean }[];
  defaultValue?: string;
  className?: string;
}) {
  const initial = defaultValue ?? items.find((i) => !i.disabled)?.value ?? items[0]?.value;
  const [value, setValue] = useState(initial);
  const active = items.find((i) => i.value === value) ?? items[0];

  return (
    <div className={cn("space-y-3", className)}>
      <div role="tablist" className="flex gap-1 border-b border-[var(--border)]">
        {items.map((item) => {
          const selected = item.value === active?.value;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={selected}
              disabled={item.disabled}
              onClick={() => setValue(item.value)}
              className={cn(
                "h-9 px-3 text-sm border-b-2 -mb-px transition-colors disabled:opacity-40",
                selected
                  ? "border-[var(--accent)] text-[var(--text)] font-medium"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text)]",
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <div key={active?.value} role="tabpanel" className="anim-fade">
        {active?.content}
      </div>
    </div>
  );
}
