"use client";

import { createDepartmentAction } from "@/app/actions/org";
import { CreateSheet } from "@/components/layout/create-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function DepartmentCreateSheet() {
  return (
    <CreateSheet title="New department" triggerLabel="New department">
      <form action={createDepartmentAction} className="flex flex-col gap-3.5">
        <Input name="code" placeholder="Code (e.g. WEB)" required maxLength={32} />
        <Input name="name" placeholder="Name" required maxLength={128} />
        <Button type="submit">Create department</Button>
      </form>
    </CreateSheet>
  );
}
