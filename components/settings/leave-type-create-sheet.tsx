"use client";

import { upsertLeaveTypeAction } from "@/app/actions/settings-admin";
import { CreateSheet } from "@/components/layout/create-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LeaveTypeCreateSheet() {
  return (
    <CreateSheet title="Add leave type" triggerLabel="Add leave type">
      <form action={upsertLeaveTypeAction} className="grid gap-3">
        <label className="text-xs font-medium grid gap-1.5">
          Key
          <Input name="key" required placeholder="casual" />
        </label>
        <label className="text-xs flex items-center gap-2">
          <input type="checkbox" name="isPaid" defaultChecked /> Paid
        </label>
        <label className="text-xs flex items-center gap-2">
          <input type="checkbox" name="halfDayAllowed" defaultChecked /> Half-day
        </label>
        <label className="text-xs flex items-center gap-2">
          <input type="checkbox" name="documentRequired" /> Document
        </label>
        <label className="text-xs font-medium grid gap-1.5">
          Accrual / yr
          <Input name="accrualDaysPerYear" type="number" step="0.5" />
        </label>
        <Button type="submit">Create</Button>
      </form>
    </CreateSheet>
  );
}
