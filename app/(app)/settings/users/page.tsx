import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { listUsersForPasswordAccess } from "@/services/auth/password-admin";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";
import {
  UsersPasswordManager,
  type EmployeeWithoutLoginRow,
  type PasswordAccessUserRow,
} from "@/components/settings/users-password-table";

export default async function UsersPasswordAccessPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "user:password_reset")) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="User accounts & passwords" />
        <EmptyState
          title="No access"
          description="Only Super Admin can manage password access for other roles and employees."
        />
      </div>
    );
  }

  const { users, employeesWithoutLogin } = await listUsersForPasswordAccess(user);
  const now = new Date();

  const userRows: PasswordAccessUserRow[] = users.map((u) => ({
    id: u.id,
    email: u.email,
    roleKey: u.role.key,
    roleName: u.role.name,
    status: u.status,
    mustChangePassword: u.mustChangePassword,
    isLocked: Boolean(u.lockedUntil && u.lockedUntil > now),
    employeeId: u.employeeId,
    employeeCode: u.employee?.employeeCode ?? null,
    fullName: u.employee?.fullName ?? null,
    departmentName: u.employee?.department?.name ?? null,
  }));

  const unlinkedRows: EmployeeWithoutLoginRow[] = employeesWithoutLogin.map((e) => ({
    id: e.id,
    employeeCode: e.employeeCode,
    fullName: e.fullName,
    email: e.email,
    status: e.status,
    departmentName: e.department?.name ?? null,
  }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="User accounts & passwords"
        description="Super Admin password access for all roles (Super Admin, Management, Team Leader, Employee) and employees."
        actions={
          <Link
            href="/settings"
            className="text-sm text-[var(--text-muted)] no-underline hover:underline"
          >
            Back to settings
          </Link>
        }
      />
      <UsersPasswordManager users={userRows} employeesWithoutLogin={unlinkedRows} />
    </div>
  );
}
