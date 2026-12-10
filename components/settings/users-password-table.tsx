"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pill } from "@/components/ui/pill";
import { Sheet } from "@/components/ui/sheet";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/feedback";
import { humanizeStatus } from "@/lib/format/status";
import {
  AdminCreateLoginForm,
  AdminResetPasswordForm,
} from "@/components/settings/admin-password-form";

export type PasswordAccessUserRow = {
  id: string;
  email: string;
  roleKey: string;
  roleName: string;
  status: string;
  mustChangePassword: boolean;
  isLocked: boolean;
  employeeId: string | null;
  employeeCode: string | null;
  fullName: string | null;
  departmentName: string | null;
};

export type EmployeeWithoutLoginRow = {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  status: string;
  departmentName: string | null;
};

const ROLE_FILTERS = [
  { key: "all", label: "All roles" },
  { key: "super_admin", label: "Super Admin" },
  { key: "management", label: "Management" },
  { key: "team_leader", label: "Team Leader" },
  { key: "employee", label: "Employee" },
] as const;

function rolePillTone(roleKey: string): "accent" | "info" | "warning" | "default" {
  if (roleKey === "super_admin") return "accent";
  if (roleKey === "management") return "info";
  if (roleKey === "team_leader") return "warning";
  return "default";
}

export function UsersPasswordManager({
  users,
  employeesWithoutLogin,
}: {
  users: PasswordAccessUserRow[];
  employeesWithoutLogin: EmployeeWithoutLoginRow[];
}) {
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [selectedUser, setSelectedUser] = useState<PasswordAccessUserRow | null>(null);
  const [selectedEmployee, setSelectedEmployee] =
    useState<EmployeeWithoutLoginRow | null>(null);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "all" && u.roleKey !== roleFilter) return false;
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        (u.fullName?.toLowerCase().includes(q) ?? false) ||
        (u.employeeCode?.toLowerCase().includes(q) ?? false) ||
        u.roleName.toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, query]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by role">
          {ROLE_FILTERS.map((f) => (
            <Button
              key={f.key}
              type="button"
              size="sm"
              variant={roleFilter === f.key ? "default" : "secondary"}
              onClick={() => setRoleFilter(f.key)}
            >
              {f.label}
            </Button>
          ))}
        </div>
        <div className="w-full sm:w-64">
          <Input
            type="search"
            placeholder="Search name, email, or code…"
            aria-label="Search users"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {filteredUsers.length === 0 ? (
        <EmptyState
          title="No matching accounts"
          description="Try clearing the role filter or search query."
        />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Account</TH>
              <TH>Role</TH>
              <TH>Department</TH>
              <TH>Status</TH>
              <TH className="text-right">Password access</TH>
            </TR>
          </THead>
          <TBody>
            {filteredUsers.map((u) => (
              <TR key={u.id}>
                <TD>
                  <div className="font-medium">
                    {u.employeeId && u.fullName ? (
                      <Link href={`/employees/${u.employeeId}`}>{u.fullName}</Link>
                    ) : (
                      <span>{u.fullName ?? u.email}</span>
                    )}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] font-mono">
                    {u.employeeCode ? `${u.employeeCode} · ` : "System account · "}
                    {u.email}
                  </div>
                </TD>
                <TD>
                  <Pill tone={rolePillTone(u.roleKey)}>{u.roleName}</Pill>
                </TD>
                <TD>{u.departmentName ?? "—"}</TD>
                <TD>
                  <div className="flex flex-wrap gap-1.5">
                    <Pill tone={u.status === "active" ? "success" : "warning"}>
                      {humanizeStatus(u.status)}
                    </Pill>
                    {u.isLocked ? <Pill tone="danger">Locked</Pill> : null}
                    {u.mustChangePassword ? (
                      <Pill tone="warning">Must change</Pill>
                    ) : null}
                  </div>
                </TD>
                <TD className="text-right">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setSelectedUser(u)}
                  >
                    Update password
                  </Button>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}

      {employeesWithoutLogin.length > 0 ? (
        <Card>
          <CardHeader>
            <div>
              <h2 className="text-sm font-semibold">Employees without login access</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Create a user login and initial password for imported or unlinked employees.
              </p>
            </div>
          </CardHeader>
          <CardBody className="p-0">
            <Table className="border-0 rounded-none shadow-none">
              <THead>
                <TR>
                  <TH>Employee</TH>
                  <TH>Department</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Action</TH>
                </TR>
              </THead>
              <TBody>
                {employeesWithoutLogin.map((emp) => (
                  <TR key={emp.id}>
                    <TD>
                      <Link href={`/employees/${emp.id}`} className="font-medium">
                        {emp.fullName}
                      </Link>
                      <div className="text-xs text-[var(--text-muted)] font-mono">
                        {emp.employeeCode} · {emp.email}
                      </div>
                    </TD>
                    <TD>{emp.departmentName ?? "—"}</TD>
                    <TD>
                      <Pill tone={emp.status === "active" ? "success" : "warning"}>
                        {humanizeStatus(emp.status)}
                      </Pill>
                    </TD>
                    <TD className="text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setSelectedEmployee(emp)}
                      >
                        Create login
                      </Button>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </CardBody>
        </Card>
      ) : null}

      <Sheet
        open={Boolean(selectedUser)}
        onOpenChange={(open) => {
          if (!open) setSelectedUser(null);
        }}
        title={
          selectedUser
            ? `Update password · ${selectedUser.fullName ?? selectedUser.email}`
            : "Update password"
        }
      >
        {selectedUser ? (
          <div className="flex flex-col gap-4">
            <div className="rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-0)] p-3 text-xs space-y-1">
              <div>
                <span className="text-[var(--text-muted)]">Role: </span>
                <span className="font-medium">{selectedUser.roleName}</span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Email: </span>
                <span className="font-mono">{selectedUser.email}</span>
              </div>
              {selectedUser.isLocked ? (
                <div className="text-[var(--warning-fg)]">
                  Updating the password will unlock this account and clear failed login attempts.
                </div>
              ) : null}
            </div>
            <AdminResetPasswordForm
              key={selectedUser.id}
              targetUserId={selectedUser.id}
              targetLabel={selectedUser.email}
              employeeId={selectedUser.employeeId ?? undefined}
            />
          </div>
        ) : null}
      </Sheet>

      <Sheet
        open={Boolean(selectedEmployee)}
        onOpenChange={(open) => {
          if (!open) setSelectedEmployee(null);
        }}
        title={
          selectedEmployee
            ? `Create login · ${selectedEmployee.fullName}`
            : "Create login"
        }
      >
        {selectedEmployee ? (
          <AdminCreateLoginForm
            key={selectedEmployee.id}
            employeeId={selectedEmployee.id}
            email={selectedEmployee.email}
          />
        ) : null}
      </Sheet>
    </div>
  );
}
