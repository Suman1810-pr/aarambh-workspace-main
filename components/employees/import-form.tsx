"use client";

import { useState, useTransition } from "react";
import { importEmployeesAction } from "@/app/actions/employee-import";
import { Button } from "@/components/ui/button";

export function EmployeeImportForm() {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  return (
    <form
      className="grid gap-3 max-w-lg"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await importEmployeesAction(fd);
          if (!res.ok) {
            setMessage(res.message);
            return;
          }
          const r = res.result;
          setMessage(
            `${r.dryRun ? "Dry-run" : "Committed"}: created=${r.created} skipped=${r.skipped} errors=${r.errors.length}` +
              (r.errors[0] ? ` · first error L${r.errors[0].line}: ${r.errors[0].message}` : ""),
          );
        });
      }}
    >
      <input type="file" name="file" accept=".csv,text/csv" required />
      <label className="text-xs flex items-center gap-2">
        <input type="checkbox" name="dryRun" defaultChecked /> Dry run (no writes)
      </label>
      <label className="text-xs flex items-center gap-2">
        <input type="checkbox" name="createUsers" /> Create login users (must change password)
      </label>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Running…" : "Run import"}
      </Button>
      {message ? <p className="text-sm font-mono">{message}</p> : null}
    </form>
  );
}
