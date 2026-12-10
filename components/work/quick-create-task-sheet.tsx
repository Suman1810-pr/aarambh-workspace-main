"use client";

import { quickCreateTaskAction } from "@/app/actions/tasks";
import { CreateSheet } from "@/components/layout/create-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function QuickCreateTaskSheet({
  view,
  departmentId,
  categoryId,
  projectId,
}: {
  view: string;
  departmentId: string;
  categoryId: string;
  projectId?: string;
}) {
  return (
    <CreateSheet title="Quick add task" triggerLabel="Quick add" triggerVariant="secondary">
      <form action={quickCreateTaskAction} className="grid gap-3">
        <input type="hidden" name="view" value={view} />
        <input type="hidden" name="departmentId" value={departmentId} />
        <input type="hidden" name="categoryId" value={categoryId} />
        {projectId ? <input type="hidden" name="projectId" value={projectId} /> : null}
        <label className="text-sm font-medium grid gap-1.5">
          Title
          <Input name="title" required placeholder="New task title" />
        </label>
        <Button type="submit">Add task</Button>
      </form>
    </CreateSheet>
  );
}
