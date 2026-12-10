"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { cn } from "@/lib/utils";

export type PaletteItem = { href: string; label: string; group: string };

/** Opens with Ctrl/Cmd+K. Lists only existing routes passed from the shell. */
export function CommandPalette({
  open,
  onOpenChange,
  items,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: PaletteItem[];
}) {
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
      if (e.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  if (!open) return null;

  const groups = Array.from(new Set(items.map((i) => i.group)));

  return (
    <div className="fixed inset-0 z-[60] grid place-items-start justify-center pt-[12vh] px-4">
      <button
        type="button"
        aria-label="Close command palette"
        className="anim-backdrop absolute inset-0 bg-[var(--overlay)] backdrop-blur-[2px]"
        onClick={() => onOpenChange(false)}
      />
      <Command
        className={cn(
          "anim-dialog relative w-full max-w-lg overflow-hidden rounded-[var(--radius-sheet)] border border-[var(--border)] bg-[var(--surface-1)] shadow-[var(--shadow-3)]",
        )}
        label="Command palette"
      >
        <Command.Input
          placeholder="Search pages and actions…"
          className="h-11 w-full border-b border-[var(--border)] bg-transparent px-4 text-sm outline-none text-[var(--text)]"
          autoFocus
        />
        <Command.List className="max-h-72 overflow-auto p-2">
          <Command.Empty className="px-3 py-6 text-center text-sm text-[var(--text-muted)]">
            No results
          </Command.Empty>
          {groups.map((group) => (
            <Command.Group
              key={group}
              heading={group}
              className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-[var(--text-muted)]"
            >
              {items
                .filter((i) => i.group === group)
                .map((item) => (
                  <Command.Item
                    key={item.href}
                    value={`${item.label} ${item.href}`}
                    onSelect={() => {
                      onOpenChange(false);
                      router.push(item.href);
                    }}
                    className="cursor-pointer rounded-[var(--radius-control)] px-2 py-2 text-sm text-[var(--text)] data-[selected=true]:bg-[var(--surface-2)]"
                  >
                    {item.label}
                  </Command.Item>
                ))}
            </Command.Group>
          ))}
        </Command.List>
      </Command>
    </div>
  );
}
