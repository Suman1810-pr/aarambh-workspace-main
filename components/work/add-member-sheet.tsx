"use client";

import { addProjectMemberAction } from "@/app/actions/projects";
import { CreateSheet } from "@/components/layout/create-sheet";
import { Button } from "@/components/ui/button";
import { selectClassName } from "@/components/layout/form-panel";

export function AddProjectMemberSheet({
  projectId,
  employees,
}: {
  projectId: string;
  employees: { id: string; fullName: string }[];
}) {
  return (
    <CreateSheet title="Add member" triggerLabel="Add member" triggerVariant="secondary">
      <form action={addProjectMemberAction} className="grid gap-3">
        <input type="hidden" name="projectId" value={projectId} />
        <select name="employeeId" required className={selectClassName}>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.fullName}
            </option>
          ))}
        </select>
        <Button type="submit">Add to project</Button>
      </form>
    </CreateSheet>
  );
}
