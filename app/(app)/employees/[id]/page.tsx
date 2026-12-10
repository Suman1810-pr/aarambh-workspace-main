import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getEmployee } from "@/services/employee/crud";
import { listDepartments } from "@/services/org/department";
import { can } from "@/lib/permissions/can";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Pill } from "@/components/ui/pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  deactivateEmployeeAction,
  updateEmployeeAction,
} from "@/app/actions/employees";
import { AppError } from "@/lib/errors";
import { PageHeader } from "@/components/layout/page-header";
import { humanizeStatus } from "@/lib/format/status";
import {
  AdminCreateLoginForm,
  AdminResetPasswordForm,
} from "@/components/settings/admin-password-form";

export default async function EmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;

  let employee;
  try {
    employee = await getEmployee(user, id);
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  }

  const canEdit = can(user, "employee:update");
  const canResetPassword = can(user, "user:password_reset");
  const departments = canEdit ? await listDepartments(user) : [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={employee.fullName}
        description={
          <span className="font-mono">
            {employee.employeeCode} · {employee.email}
          </span>
        }
        actions={
          <>
            <Pill tone={employee.status === "active" ? "success" : "warning"}>
              {humanizeStatus(employee.status)}
            </Pill>
            <Link
              href="/employees"
              className="text-sm text-[var(--text-muted)] no-underline hover:underline"
            >
              Back
            </Link>
          </>
        }
      />
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <h2 className="text-sm font-medium">Organisation</h2>
          </CardHeader>
          <CardBody className="text-sm grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-2 break-words">
            <span className="text-[var(--text-muted)]">Department</span>
            <span>{employee.department?.name ?? "—"}</span>
            <span className="text-[var(--text-muted)]">Designation</span>
            <span>{employee.designation?.name ?? "—"}</span>
            <span className="text-[var(--text-muted)]">Role</span>
            <span>{employee.user?.role.name ?? "—"}</span>
            <span className="text-[var(--text-muted)]">Mobile</span>
            <span>{employee.mobile ?? "—"}</span>
            <span className="text-[var(--text-muted)]">Joined</span>
            <span>{employee.joiningDate.toISOString().slice(0, 10)}</span>
          </CardBody>
        </Card>
        <Card>
          <CardHeader>
            <h2 className="text-sm font-medium">Position history</h2>
          </CardHeader>
          <CardBody className="text-sm space-y-2">
            {employee.positions.map((p) => (
              <div key={p.id} className="border-b border-[var(--border)] pb-2 last:border-0">
                <div className="font-medium">{humanizeStatus(p.status)}</div>
                <div className="text-[var(--text-muted)] text-xs">
                  From {p.effectiveFrom.toISOString().slice(0, 10)}
                  {p.effectiveTo ? ` to ${p.effectiveTo.toISOString().slice(0, 10)}` : " · current"}
                  {p.changeReason ? ` · ${p.changeReason}` : ""}
                </div>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      {canEdit && employee.status === "active" ? (
        <Card className="max-w-xl">
          <CardHeader>
            <h2 className="text-sm font-medium">Edit employee</h2>
          </CardHeader>
          <CardBody>
            <form action={updateEmployeeAction} className="flex flex-col gap-3">
              <input type="hidden" name="id" value={employee.id} />
              <label className="text-sm flex flex-col gap-1">
                Full name
                <Input name="fullName" required defaultValue={employee.fullName} maxLength={160} />
              </label>
              <label className="text-sm flex flex-col gap-1">
                Mobile
                <Input name="mobile" defaultValue={employee.mobile ?? ""} maxLength={32} />
              </label>
              <label className="text-sm flex flex-col gap-1">
                Department
                <select
                  name="departmentId"
                  required
                  defaultValue={employee.departmentId ?? undefined}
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
                  defaultValue={employee.designationId ?? undefined}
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
              <Button type="submit">Save changes</Button>
            </form>
          </CardBody>
        </Card>
      ) : null}

      {canResetPassword ? (
        <Card className="max-w-xl">
          <CardHeader>
            <div className="flex items-center justify-between gap-2 w-full">
              <h2 className="text-sm font-medium">Password &amp; login access</h2>
              {employee.user ? (
                <div className="flex items-center gap-1.5">
                  <Pill tone={employee.user.status === "active" ? "success" : "warning"}>
                    {humanizeStatus(employee.user.status)}
                  </Pill>
                  {employee.user.mustChangePassword ? (
                    <Pill tone="warning">Must change</Pill>
                  ) : null}
                </div>
              ) : (
                <Pill tone="default">No login account</Pill>
              )}
            </div>
          </CardHeader>
          <CardBody>
            {employee.user ? (
              <AdminResetPasswordForm
                targetUserId={employee.user.id}
                targetLabel={employee.user.email}
                employeeId={employee.id}
              />
            ) : (
              <AdminCreateLoginForm employeeId={employee.id} email={employee.email} />
            )}
          </CardBody>
        </Card>
      ) : null}

      {can(user, "employee:deactivate") && employee.status === "active" ? (
        <form action={deactivateEmployeeAction}>
          <input type="hidden" name="id" value={employee.id} />
          <Button type="submit" variant="danger">
            Deactivate employee
          </Button>
        </form>
      ) : null}
    </div>
  );
}
