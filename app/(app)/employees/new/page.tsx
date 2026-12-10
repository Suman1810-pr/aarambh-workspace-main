import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { listDepartments } from "@/services/org/department";
import { createEmployeeAction } from "@/app/actions/employees";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";

export default async function NewEmployeePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "employee:create")) redirect("/employees");

  const departments = await listDepartments(user);
  const canAssignSuperAdmin = can(user, "role:manage");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="New employee"
        description="Creates the person, their current position, and a login. They must change the temporary password on first sign-in."
      />
      <Card className="max-w-xl">
        <CardHeader>
          <h2 className="text-sm font-medium">Details</h2>
        </CardHeader>
        <CardBody>
          <form action={createEmployeeAction} className="flex flex-col gap-3">
            <label className="text-sm flex flex-col gap-1">
              Full name
              <Input name="fullName" required maxLength={160} />
            </label>
            <label className="text-sm flex flex-col gap-1">
              Email
              <Input name="email" type="email" required maxLength={255} />
            </label>
            <label className="text-sm flex flex-col gap-1">
              Mobile
              <Input name="mobile" maxLength={32} />
            </label>
            <label className="text-sm flex flex-col gap-1">
              Joining date
              <Input name="joiningDate" type="date" required />
            </label>
            <label className="text-sm flex flex-col gap-1">
              Department
              <select
                name="departmentId"
                required
                className="h-8 rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-1)] px-2 text-sm"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm flex flex-col gap-1">
              Designation
              <select
                name="designationId"
                required
                className="h-8 rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-1)] px-2 text-sm"
              >
                {departments.flatMap((d) =>
                  d.designations.map((des) => (
                    <option key={des.id} value={des.id}>
                      {d.name} — {des.name}
                    </option>
                  )),
                )}
              </select>
            </label>
            <label className="text-sm flex flex-col gap-1">
              Role
              <select
                name="roleKey"
                required
                className="h-8 rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-1)] px-2 text-sm"
                defaultValue="employee"
              >
                <option value="employee">Employee</option>
                <option value="team_leader">Team Leader</option>
                <option value="management">Management</option>
                {canAssignSuperAdmin ? (
                  <option value="super_admin">Super Admin</option>
                ) : null}
              </select>
            </label>
            <label className="text-sm flex flex-col gap-1">
              Temporary password
              <PasswordInput
                name="temporaryPassword"
                required
                minLength={8}
                autoComplete="new-password"
              />
            </label>
            <Button type="submit">Create employee</Button>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
