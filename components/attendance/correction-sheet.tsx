"use client";

import { requestCorrectionAction } from "@/app/actions/attendance";
import { CreateSheet } from "@/components/layout/create-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function CorrectionRequestSheet() {
  return (
    <CreateSheet
      title="Request correction"
      triggerLabel="Request correction"
      triggerVariant="secondary"
    >
      <form action={requestCorrectionAction} className="grid gap-3">
        <Input name="workDate" type="date" required aria-label="Work date" />
        <Input name="reason" required placeholder="Reason" aria-label="Reason" />
        <Input
          name="proposedCheckInAt"
          type="datetime-local"
          aria-label="Proposed check-in"
        />
        <Input
          name="proposedCheckOutAt"
          type="datetime-local"
          aria-label="Proposed check-out"
        />
        <Button type="submit">Submit correction</Button>
      </form>
    </CreateSheet>
  );
}
