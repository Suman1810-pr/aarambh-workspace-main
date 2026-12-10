"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import {
  adminCreateEmployeeLoginAction,
  adminResetUserPasswordAction,
  type AdminPasswordState,
} from "@/app/actions/password";

export function AdminResetPasswordForm({
  targetUserId,
  targetLabel,
  employeeId,
}: {
  targetUserId: string;
  targetLabel: string;
  employeeId?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<AdminPasswordState, FormData>(
    adminResetUserPasswordAction,
    null,
  );

  useEffect(() => {
    if (state?.success) {
      formRef.current?.reset();
    }
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3">
      <input type="hidden" name="targetUserId" value={targetUserId} />
      {employeeId ? <input type="hidden" name="employeeId" value={employeeId} /> : null}
      <div className="text-xs text-[var(--text-muted)]">
        Updating password for <span className="font-mono text-[var(--text)]">{targetLabel}</span>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        New password
        <PasswordInput
          name="newPassword"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Confirm new password
        <PasswordInput
          name="confirmPassword"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
        />
      </label>
      <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <input type="checkbox" name="requirePasswordChange" defaultChecked />
        Require password change on next sign-in
      </label>
      {state?.error ? (
        <p className="text-sm text-[var(--danger-fg)]" role="alert">
          {state.error}
        </p>
      ) : null}
      {state?.success ? (
        <p className="text-sm text-[var(--success-fg)]" role="status">
          {state.success}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Updating…" : "Update password"}
      </Button>
    </form>
  );
}

export function AdminCreateLoginForm({
  employeeId,
  email,
}: {
  employeeId: string;
  email: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<AdminPasswordState, FormData>(
    adminCreateEmployeeLoginAction,
    null,
  );

  useEffect(() => {
    if (state?.success) {
      formRef.current?.reset();
    }
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3">
      <input type="hidden" name="employeeId" value={employeeId} />
      <div className="text-xs text-[var(--text-muted)]">
        Create login access for <span className="font-mono text-[var(--text)]">{email}</span>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        Role
        <select
          name="roleKey"
          required
          defaultValue="employee"
          className="h-9 rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-0)] px-2 text-sm"
        >
          <option value="employee">Employee</option>
          <option value="team_leader">Team Leader</option>
          <option value="management">Management</option>
          <option value="super_admin">Super Admin</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Initial password
        <PasswordInput
          name="newPassword"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Confirm initial password
        <PasswordInput
          name="confirmPassword"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
        />
      </label>
      <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <input type="checkbox" name="requirePasswordChange" defaultChecked />
        Require password change on next sign-in
      </label>
      {state?.error ? (
        <p className="text-sm text-[var(--danger-fg)]" role="alert">
          {state.error}
        </p>
      ) : null}
      {state?.success ? (
        <p className="text-sm text-[var(--success-fg)]" role="status">
          {state.success}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create login & set password"}
      </Button>
    </form>
  );
}
