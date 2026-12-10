import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { listEmployees } from "@/services/employee/crud";
import { can } from "@/lib/permissions/can";
import { Pill } from "@/components/ui/pill";
import { EmptyState } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { humanizeStatus } from "@/lib/format/status";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";

export default async function EmployeesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "employee:read")) redirect("/dashboard");

  const employees = await listEmployees(user);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Employees"
        description={`${employees.length} people in your scope`}
        actions={
          can(user, "employee:create") ? (
            <>
              <Link href="/employees/import">
                <Button type="button" variant="secondary">
                  Import CSV
                </Button>
              </Link>
              <Link href="/employees/new">
                <Button type="button">New employee</Button>
              </Link>
            </>
          ) : null
        }
      />

      {employees.length === 0 ? (
        <EmptyState
          title="No employees yet"
          description="Add people to departments so work, time, and attendance can be tracked."
          action={
            can(user, "employee:create")
              ? { href: "/employees/new", label: "New employee" }
              : undefined
          }
        />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Name</TH>
              <TH>Code</TH>
              <TH>Department</TH>
              <TH>Role</TH>
              <TH>Status</TH>
            </TR>
          </THead>
          <TBody>
            {employees.map((e) => (
              <TR key={e.id}>
                <TD>
                  <Link href={`/employees/${e.id}`} className="font-medium">
                    {e.fullName}
                  </Link>
                  <div className="text-xs text-[var(--text-muted)]">{e.email}</div>
                </TD>
                <TD className="font-mono text-xs tabular-nums">{e.employeeCode}</TD>
                <TD>{e.department?.name ?? "—"}</TD>
                <TD>{e.user?.role.name ?? "—"}</TD>
                <TD>
                  <Pill tone={e.status === "active" ? "success" : "warning"}>
                    {humanizeStatus(e.status)}
                  </Pill>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </div>
  );
}
