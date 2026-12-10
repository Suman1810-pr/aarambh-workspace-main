import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { listDepartments } from "@/services/org/department";
import { listEmployees } from "@/services/employee/crud";
import {
  assignDepartmentLeadAction,
  createDesignationAction,
  endDepartmentLeadAction,
  softDeleteDepartmentAction,
  softDeleteDesignationAction,
} from "@/app/actions/org";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/ui/pill";
import { PageHeader } from "@/components/layout/page-header";
import { DepartmentCreateSheet } from "@/components/org/department-create-sheet";

export default async function DepartmentsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "department:manage") && !can(user, "employee:create") && !can(user, "employee:read")) {
    redirect("/dashboard");
  }

  const departments = await listDepartments(user);
  const canManageDept = can(user, "department:manage");
  const canManageDes = can(user, "designation:manage");
  const employees = canManageDept ? await listEmployees(user) : [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Departments"
        description="Departments and designations used for organisation structure."
        actions={canManageDept ? <DepartmentCreateSheet /> : null}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {departments.map((d) => (
          <Card key={d.id} elevated>
            <CardHeader>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-medium">{d.name}</h2>
                <span className="font-mono text-xs text-[var(--text-muted)]">{d.code}</span>
              </div>
              <Pill tone={d.isActive ? "success" : "warning"}>
                {d.isActive ? "Active" : "Inactive"}
              </Pill>
            </CardHeader>
            <CardBody className="space-y-3 text-sm">
              <div>
                <div className="text-[var(--text-muted)] text-xs mb-1">Designations</div>
                <ul className="space-y-1">
                  {d.designations.map((des) => (
                    <li key={des.id} className="flex items-center justify-between gap-2">
                      <span>{des.name}</span>
                      {canManageDes ? (
                        <form action={softDeleteDesignationAction}>
                          <input type="hidden" name="id" value={des.id} />
                          <Button type="submit" variant="ghost" size="sm">
                            Remove
                          </Button>
                        </form>
                      ) : null}
                    </li>
                  ))}
                </ul>
                {canManageDes ? (
                  <form action={createDesignationAction} className="flex flex-wrap gap-2 pt-2">
                    <input type="hidden" name="departmentId" value={d.id} />
                    <Input name="name" placeholder="New designation" required className="flex-1 min-w-[10rem]" />
                    <Button type="submit" variant="secondary">
                      Add
                    </Button>
                  </form>
                ) : null}
              </div>

              <div>
                <div className="text-[var(--text-muted)] text-xs mb-1">Department leads</div>
                <ul className="space-y-1">
                  {d.leads.length === 0 ? (
                    <li className="text-[var(--text-muted)] text-xs">None assigned</li>
                  ) : (
                    d.leads.map((lead) => (
                      <li key={lead.id} className="flex items-center justify-between gap-2">
                        <span>{lead.employee.fullName}</span>
                        {canManageDept ? (
                          <form action={endDepartmentLeadAction}>
                            <input type="hidden" name="id" value={lead.id} />
                            <Button type="submit" variant="ghost" size="sm">
                              End
                            </Button>
                          </form>
                        ) : null}
                      </li>
                    ))
                  )}
                </ul>
                {canManageDept ? (
                  <form action={assignDepartmentLeadAction} className="flex flex-col gap-2 pt-2">
                    <input type="hidden" name="departmentId" value={d.id} />
                    <select
                      name="employeeId"
                      required
                      className="h-8 rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-1)] px-2 text-sm"
                    >
                      <option value="">Select employee</option>
                      {employees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.fullName}
                        </option>
                      ))}
                    </select>
                    <div className="flex flex-wrap gap-2">
                      <Input
                        name="effectiveFrom"
                        type="date"
                        required
                        defaultValue={new Date().toISOString().slice(0, 10)}
                        className="flex-1 min-w-[9rem]"
                      />
                      <Button type="submit" variant="secondary">
                        Assign lead
                      </Button>
                    </div>
                  </form>
                ) : null}
              </div>

              {canManageDept ? (
                <form action={softDeleteDepartmentAction} className="pt-1">
                  <input type="hidden" name="id" value={d.id} />
                  <Button type="submit" variant="danger" size="sm">
                    Soft-delete department
                  </Button>
                </form>
              ) : null}
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );
}
