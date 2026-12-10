import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { EMPLOYEE_CSV_TEMPLATE } from "@/services/employee/import";
import { EmployeeImportForm } from "@/components/employees/import-form";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";

export default async function EmployeeImportPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "employee:create")) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Import employees" />
        <EmptyState title="No access" description="employee:create required." />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Import employees (CSV)"
        description={
          <>
            Dry-run first. Columns: {EMPLOYEE_CSV_TEMPLATE.trim()}
            <br />
            <Link href="/employees">Back to employees</Link>
          </>
        }
      />
      <Card>
        <CardHeader>
          <span className="text-sm font-medium">Upload</span>
        </CardHeader>
        <CardBody>
          <EmployeeImportForm />
          <p className="text-xs text-[var(--text-muted)] mt-4">
            Tip: use dry-run, fix errors, then uncheck dry-run to commit. Unknown designations are
            created on commit.
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
