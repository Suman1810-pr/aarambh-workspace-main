"use client";

import { proposeTargetAction } from "@/app/actions/appraisal";
import { CreateSheet } from "@/components/layout/create-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { selectClassName } from "@/components/layout/form-panel";

export function ProposeTargetSheet({
  employees,
  defs,
}: {
  employees: { id: string; fullName: string }[];
  defs: { id: string; name: string }[];
}) {
  return (
    <CreateSheet title="Propose target" triggerLabel="Propose target">
      <form action={proposeTargetAction} className="grid gap-3">
        <select name="employeeId" required className={selectClassName}>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.fullName}
            </option>
          ))}
        </select>
        <select name="kpiDefinitionId" required className={selectClassName}>
          {defs.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <Input name="periodMonth" placeholder="YYYY-MM" required aria-label="Period" />
        <Input
          name="baseValue"
          type="number"
          step="0.01"
          defaultValue={120}
          required
          aria-label="Base"
        />
        <select name="targetType" className={selectClassName} defaultValue="numeric">
          <option value="numeric">Numeric</option>
          <option value="percentage">Percentage</option>
          <option value="checklist">Checklist</option>
        </select>
        <Button type="submit">Propose</Button>
      </form>
    </CreateSheet>
  );
}
