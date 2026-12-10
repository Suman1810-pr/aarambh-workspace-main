"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { applyLeaveSheetAction, type ApplyLeaveState } from "@/app/actions/leave";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { selectClassName } from "@/components/layout/form-panel";

export function ApplyLeaveSheet({
  types,
}: {
  types: { id: string; key: string; documentRequired: boolean }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<ApplyLeaveState, FormData>(
    async (prev, formData) => {
      const res = await applyLeaveSheetAction(prev, formData);
      if (res?.ok) {
        formRef.current?.reset();
        setOpen(false);
        if (res.warnName) {
          router.push(`/leave?warn=${encodeURIComponent(res.warnName)}`);
        } else {
          router.refresh();
        }
      }
      return res;
    },
    null,
  );

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        Apply leave
      </Button>
      <Sheet open={open} onOpenChange={setOpen} title="Apply for leave">
        <form ref={formRef} action={action} className="grid gap-3">
          <select
            name="leaveTypeId"
            required
            aria-label="Leave type"
            className={selectClassName}
          >
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.key}
                {t.documentRequired ? " (doc required)" : ""}
              </option>
            ))}
          </select>
          <Input name="reason" placeholder="Reason" aria-label="Reason" />
          <Input name="startDate" type="date" required aria-label="Start date" />
          <Input name="endDate" type="date" required aria-label="End date" />
          <label className="text-xs flex items-center gap-2">
            <input type="checkbox" name="startHalfDay" /> Start half day
          </label>
          <label className="text-xs flex items-center gap-2">
            <input type="checkbox" name="endHalfDay" /> End half day
          </label>
          <Input name="document" type="file" aria-label="Document" />
          {state?.error ? (
            <p className="text-sm text-[var(--danger-fg)]" role="alert">
              {state.error}
            </p>
          ) : null}
          <Button type="submit" disabled={pending}>
            {pending ? "Submitting…" : "Submit application"}
          </Button>
        </form>
      </Sheet>
    </>
  );
}
