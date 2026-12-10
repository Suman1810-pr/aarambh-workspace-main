"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import {
  changePasswordAction,
  type ChangePasswordState,
} from "@/app/actions/password";

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState<ChangePasswordState, FormData>(
    changePasswordAction,
    null,
  );

  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        Current password
        <PasswordInput
          name="currentPassword"
          autoComplete="current-password"
          required
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        New password
        <PasswordInput
          name="newPassword"
          autoComplete="new-password"
          required
          minLength={8}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Confirm new password
        <PasswordInput
          name="confirmPassword"
          autoComplete="new-password"
          required
          minLength={8}
        />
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
        {pending ? "Saving…" : "Update password"}
      </Button>
    </form>
  );
}