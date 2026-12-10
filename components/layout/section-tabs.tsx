"use client";

import { Suspense, useCallback, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

export type SectionTab = {
  value: string;
  label: string;
  content: React.ReactNode;
  disabled?: boolean;
  count?: number;
};

function SectionTabsInner({
  items,
  defaultValue,
  paramKey = "tab",
  urlSync = true,
  className,
}: {
  items: SectionTab[];
  defaultValue?: string;
  paramKey?: string;
  urlSync?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const fromUrl = urlSync ? searchParams.get(paramKey) : null;
  const valuesKey = items.map((i) => i.value).join("|");
  const fallback = useMemo(
    () => defaultValue ?? items.find((i) => !i.disabled)?.value ?? items[0]?.value ?? "",
    // eslint-disable-next-line react-hooks/exhaustive-deps -- valuesKey captures tab identity
    [defaultValue, valuesKey],
  );
  const allowed = useMemo(
    () => new Set(items.filter((i) => !i.disabled).map((i) => i.value)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [valuesKey],
  );
  const urlValue = fromUrl && allowed.has(fromUrl) ? fromUrl : fallback;
  const [localValue, setLocalValue] = useState(fallback);
  const [pending, setPending] = useState<{ forUrl: string | null; value: string } | null>(null);
  const value = urlSync
    ? pending && pending.forUrl === fromUrl
      ? pending.value
      : urlValue
    : localValue;

  const select = useCallback(
    (next: string) => {
      if (!urlSync) {
        setLocalValue(next);
        return;
      }
      setPending({ forUrl: fromUrl, value: next });
      const params = new URLSearchParams(searchParams.toString());
      if (next === fallback) params.delete(paramKey);
      else params.set(paramKey, next);
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [fallback, fromUrl, paramKey, pathname, router, searchParams, urlSync],
  );

  const active = items.find((i) => i.value === value) ?? items.find((i) => !i.disabled);

  return (
    <div className={cn("space-y-4", className)}>
      <div
        role="tablist"
        aria-label="Sections"
        className="flex gap-1 overflow-x-auto border-b border-[var(--border)] -mx-1 px-1"
      >
        {items.map((item) => {
          const selected = item.value === active?.value;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={selected}
              disabled={item.disabled}
              onClick={() => select(item.value)}
              className={cn(
                "h-9 px-3 text-sm border-b-2 -mb-px transition-colors disabled:opacity-40 shrink-0 inline-flex items-center gap-1.5",
                selected
                  ? "border-[var(--accent)] text-[var(--text)] font-medium"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text)]",
              )}
            >
              {item.label}
              {typeof item.count === "number" && item.count > 0 ? (
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-subtle)]">
                  {item.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div key={active?.value} role="tabpanel" className="anim-fade min-w-0">
        {active?.content}
      </div>
    </div>
  );
}

export function SectionTabs(props: {
  items: SectionTab[];
  defaultValue?: string;
  paramKey?: string;
  urlSync?: boolean;
  className?: string;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-9 border-b border-[var(--border)]" />
          <div className="h-24 rounded-[var(--radius-card)] bg-[var(--surface-2)]" />
        </div>
      }
    >
      <SectionTabsInner {...props} />
    </Suspense>
  );
}
