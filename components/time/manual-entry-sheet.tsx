"use client";

import { addManualEntryAction } from "@/app/actions/timesheets";
import { CreateSheet } from "@/components/layout/create-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { selectClassName } from "@/components/layout/form-panel";

export function ManualEntrySheet({
  timesheetVersion,
  weekParam,
  focusDay,
  categories,
  tasks,
}: {
  timesheetVersion: number;
  weekParam: string;
  focusDay: string;
  categories: { id: string; name: string; key: string; requiresTask: boolean }[];
  tasks: { id: string; title: string }[];
}) {
  const defaultCategory =
    categories.find((c) => c.key === "productive")?.id ?? categories[0]?.id;

  return (
    <CreateSheet title="Add manual entry" triggerLabel="Add entry" triggerVariant="secondary">
      <form action={addManualEntryAction} className="grid gap-3">
        <input type="hidden" name="expectedVersion" value={timesheetVersion} />
        <input type="hidden" name="week" value={weekParam} />
        <label className="text-xs font-medium text-[var(--text-muted)] grid gap-1.5">
          Work date
          <Input name="workDate" type="date" required defaultValue={focusDay} />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className="text-xs font-medium text-[var(--text-muted)] grid gap-1.5">
            Start
            <Input name="startAt" type="datetime-local" required />
          </label>
          <label className="text-xs font-medium text-[var(--text-muted)] grid gap-1.5">
            End
            <Input name="endAt" type="datetime-local" required />
          </label>
        </div>
        <label className="text-xs font-medium text-[var(--text-muted)] grid gap-1.5">
          Category
          <select
            name="timeCategoryId"
            required
            className={selectClassName}
            defaultValue={defaultCategory}
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.requiresTask ? " (task)" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-[var(--text-muted)] grid gap-1.5">
          Task (when productive)
          <select name="taskId" className={selectClassName} defaultValue="">
            <option value="">None</option>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
        <Input name="description" placeholder="Description" />
        <Input name="manualReason" required placeholder="Mandatory reason (manual)" />
        <Button type="submit">Add flagged manual entry</Button>
      </form>
    </CreateSheet>
  );
}
