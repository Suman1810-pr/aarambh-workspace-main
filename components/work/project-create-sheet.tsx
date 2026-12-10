"use client";

import { createProjectAction } from "@/app/actions/projects";
import { CreateSheet } from "@/components/layout/create-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { selectClassName } from "@/components/layout/form-panel";

export function ProjectCreateSheet({
  departments,
  employees,
}: {
  departments: { id: string; name: string }[];
  employees: { id: string; fullName: string }[];
}) {
  return (
    <CreateSheet title="New project" triggerLabel="New project">
      <form action={createProjectAction} className="flex flex-col gap-3.5">
        <label className="text-sm flex flex-col gap-1.5 font-medium">
          Name
          <Input name="name" required maxLength={160} />
        </label>
        <label className="text-sm flex flex-col gap-1.5 font-medium">
          Type
          <select name="type" className={selectClassName} defaultValue="internal">
            <option value="internal">Internal</option>
            <option value="client">Client</option>
          </select>
        </label>
        <label className="text-sm flex flex-col gap-1.5 font-medium">
          Department
          <select name="departmentId" required className={selectClassName}>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm flex flex-col gap-1.5 font-medium">
          Owner
          <select name="ownerId" required className={selectClassName}>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm flex flex-col gap-1.5 font-medium">
          Start date
          <Input name="startDate" type="date" />
        </label>
        <label className="text-sm flex flex-col gap-1.5 font-medium">
          Estimated hours
          <Input
            name="estimatedHours"
            type="number"
            min="0.01"
            max="99999.99"
            step="0.25"
            placeholder="40.00"
          />
        </label>
        <Button type="submit" className="mt-1">
          Create project
        </Button>
      </form>
    </CreateSheet>
  );
}
