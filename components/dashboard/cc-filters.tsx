import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardBody } from "@/components/ui/card";
import { selectClassName } from "@/components/layout/form-panel";

export function CommandCenterFilters({
  from,
  to,
  departmentId,
  employeeId,
  projectId,
  status,
  departments,
  employees,
  projects,
}: {
  from: string;
  to: string;
  departmentId?: string;
  employeeId?: string;
  projectId?: string;
  status?: string;
  departments: { id: string; name: string }[];
  employees: { id: string; fullName: string }[];
  projects: { id: string; name: string }[];
}) {
  return (
    <Card
      elevated
      className="overflow-hidden sticky top-0 z-20 backdrop-blur-sm bg-[color-mix(in_oklch,var(--surface-1)_92%,transparent)]"
    >
      <CardBody className="p-3 sm:p-4">
        <form
          method="get"
          className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-7 items-end"
        >
          <label className="grid gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            From
            <Input name="from" type="date" defaultValue={from} />
          </label>
          <label className="grid gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            To
            <Input name="to" type="date" defaultValue={to} />
          </label>
          <label className="grid gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            Department
            <select
              name="departmentId"
              defaultValue={departmentId ?? ""}
              className={selectClassName}
            >
              <option value="">All</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            Employee
            <select
              name="employeeId"
              defaultValue={employeeId ?? ""}
              className={selectClassName}
            >
              <option value="">All</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            Project
            <select name="projectId" defaultValue={projectId ?? ""} className={selectClassName}>
              <option value="">All</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            Status
            <select name="status" defaultValue={status ?? ""} className={selectClassName}>
              <option value="">Any</option>
              <option value="in_progress">In progress</option>
              <option value="submitted_for_review">In review</option>
              <option value="assigned">Assigned</option>
              <option value="approved">Approved</option>
            </select>
          </label>
          <Button type="submit" className="w-full xl:w-auto">
            Apply filters
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
