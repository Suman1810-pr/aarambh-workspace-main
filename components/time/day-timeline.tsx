"use client";

import { useMemo, useState, useTransition } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { updateDraftEntryAction } from "@/app/actions/timesheets";

export type TimelineEntry = {
  id: string;
  startAt: string;
  endAt: string;
  source: string;
  label: string;
  durationHours: number;
  editable: boolean;
};

const DAY_START_MIN = 8 * 60;
const DAY_END_MIN = 20 * 60;
const SPAN = DAY_END_MIN - DAY_START_MIN;

function toMinutes(iso: string) {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes();
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export function DayTimeline({
  dayLabel,
  entries,
  expectedVersion,
  weekParam,
}: {
  dayLabel: string;
  entries: TimelineEntry[];
  expectedVersion: number;
  weekParam: string;
}) {
  const [pending, startTransition] = useTransition();
  const [dragId, setDragId] = useState<string | null>(null);
  const [edge, setEdge] = useState<"start" | "end" | null>(null);

  const blocks = useMemo(
    () =>
      entries.map((e) => {
        const start = clamp(toMinutes(e.startAt), DAY_START_MIN, DAY_END_MIN);
        const end = clamp(toMinutes(e.endAt), DAY_START_MIN, DAY_END_MIN);
        const left = ((start - DAY_START_MIN) / SPAN) * 100;
        const width = Math.max(2, ((end - start) / SPAN) * 100);
        return { ...e, left, width, startMin: start, endMin: end };
      }),
    [entries],
  );

  function onPointerDown(
    entryId: string,
    which: "start" | "end",
    ev: React.PointerEvent,
  ) {
    ev.preventDefault();
    ev.stopPropagation();
    setDragId(entryId);
    setEdge(which);
    (ev.target as HTMLElement).setPointerCapture(ev.pointerId);
  }

  function onPointerMove(ev: React.PointerEvent, block: (typeof blocks)[0]) {
    if (dragId !== block.id || !edge) return;
    const rect = (ev.currentTarget as HTMLElement)
      .closest("[data-timeline]")
      ?.getBoundingClientRect();
    if (!rect) return;
    const ratio = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
    const minutes = Math.round(DAY_START_MIN + ratio * SPAN);
    // Visual-only until pointer up; store on dataset
    (ev.currentTarget as HTMLElement).dataset.preview = String(minutes);
  }

  function onPointerUp(ev: React.PointerEvent, block: (typeof blocks)[0]) {
    if (dragId !== block.id || !edge) return;
    const rect = (ev.currentTarget as HTMLElement)
      .closest("[data-timeline]")
      ?.getBoundingClientRect();
    setDragId(null);
    setEdge(null);
    if (!rect || !block.editable) return;
    const ratio = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
    const minutes = Math.round((DAY_START_MIN + ratio * SPAN) / 5) * 5;
    const base = new Date(block.startAt);
    base.setHours(0, 0, 0, 0);
    const start = new Date(block.startAt);
    const end = new Date(block.endAt);
    if (edge === "start") {
      start.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    } else {
      end.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    }
    if (end.getTime() <= start.getTime()) return;
    const fd = new FormData();
    fd.set("entryId", block.id);
    fd.set("startAt", start.toISOString());
    fd.set("endAt", end.toISOString());
    fd.set("expectedVersion", String(expectedVersion));
    fd.set("week", weekParam);
    startTransition(() => {
      void updateDraftEntryAction(fd);
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">{dayLabel}</h3>
        {pending ? (
          <span className="text-xs text-[var(--text-muted)]">Saving…</span>
        ) : null}
      </div>
      <div
        data-timeline
        className="relative h-16 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-0)]"
      >
        {[9, 12, 15, 18].map((h) => (
          <div
            key={h}
            className="absolute top-0 bottom-0 border-l border-dashed border-[var(--border)]"
            style={{ left: `${((h * 60 - DAY_START_MIN) / SPAN) * 100}%` }}
          >
            <span className="absolute top-0 left-0.5 text-[10px] text-[var(--text-muted)] font-mono">
              {h}:00
            </span>
          </div>
        ))}
        {blocks.map((b) => (
          <div
            key={b.id}
            className={cn(
              "absolute top-5 bottom-2 rounded-md border text-[10px] px-1 overflow-hidden",
              b.source === "manual"
                ? "bg-[repeating-linear-gradient(-45deg,var(--surface-1),var(--surface-1)_3px,var(--border)_3px,var(--border)_4px)] border-[var(--border)]"
                : "bg-[var(--accent-soft)] border-[var(--accent)]",
              !b.editable && "opacity-80",
            )}
            style={{ left: `${b.left}%`, width: `${b.width}%` }}
            title={`${b.label} · ${b.durationHours.toFixed(2)}h`}
            onPointerMove={(e) => onPointerMove(e, b)}
            onPointerUp={(e) => onPointerUp(e, b)}
          >
            <div className="truncate font-medium">{b.label}</div>
            {b.editable ? (
              <>
                <button
                  type="button"
                  aria-label="Drag start"
                  className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize bg-transparent"
                  onPointerDown={(e) => onPointerDown(b.id, "start", e)}
                />
                <button
                  type="button"
                  aria-label="Drag end"
                  className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize bg-transparent"
                  onPointerDown={(e) => onPointerDown(b.id, "end", e)}
                />
              </>
            ) : null}
          </div>
        ))}
      </div>
      {blocks.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">No blocks this day.</p>
      ) : (
        <ul className="text-xs space-y-1">
          {blocks.map((b) => (
            <li key={b.id} className="flex gap-2 items-center">
              <span className="font-mono tabular-nums">
                {new Date(b.startAt).toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                –
                {new Date(b.endAt).toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
              <span className="truncate">{b.label}</span>
              {b.source === "manual" ? (
                <span className="text-[var(--warning-fg)]">manual</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {entries.some((e) => e.editable) ? (
        <p className="text-xs text-[var(--text-muted)]">
          Drag block edges to adjust draft entries. Overlaps are rejected.
        </p>
      ) : (
        <Button type="button" variant="secondary" size="sm" disabled>
          Read-only (submitted or approved)
        </Button>
      )}
    </div>
  );
}
