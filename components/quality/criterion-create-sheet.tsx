"use client";

import { upsertCriterionAction } from "@/app/actions/quality";
import { CreateSheet } from "@/components/layout/create-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { selectClassName } from "@/components/layout/form-panel";

export function CriterionCreateSheet({
  departments,
}: {
  departments: { id: string; name: string }[];
}) {
  return (
    <CreateSheet title="Add criterion" triggerLabel="Add criterion" triggerVariant="secondary">
      <form action={upsertCriterionAction} className="grid gap-3">
        <Input name="name" required placeholder="Criterion name" />
        <select name="departmentId" className={selectClassName} defaultValue="">
          <option value="">Global</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <Button type="submit">Add criterion</Button>
      </form>
    </CreateSheet>
  );
}
