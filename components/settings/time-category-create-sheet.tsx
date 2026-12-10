"use client";

import { upsertTimeCategoryAction } from "@/app/actions/settings-admin";
import { CreateSheet } from "@/components/layout/create-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function TimeCategoryCreateSheet() {
  return (
    <CreateSheet title="Add category" triggerLabel="Add category">
      <form action={upsertTimeCategoryAction} className="grid gap-3">
        <label className="text-xs font-medium grid gap-1.5">
          Key
          <Input name="key" required />
        </label>
        <label className="text-xs font-medium grid gap-1.5">
          Name
          <Input name="name" required />
        </label>
        <label className="text-xs flex items-center gap-2">
          <input type="checkbox" name="isProductive" defaultChecked /> Productive
        </label>
        <label className="text-xs flex items-center gap-2">
          <input type="checkbox" name="requiresTask" defaultChecked /> Requires task
        </label>
        <Button type="submit">Create</Button>
      </form>
    </CreateSheet>
  );
}
