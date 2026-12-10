import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { prisma } from "@/lib/prisma";
import { upsertLeaveTypeAction } from "@/app/actions/settings-admin";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";
import { LeaveTypeCreateSheet } from "@/components/settings/leave-type-create-sheet";

export default async function LeaveTypesSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "policy:manage")) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Leave types" />
        <EmptyState title="No access" description="Policy manage required." />
      </div>
    );
  }
  const types = await prisma.leaveType.findMany({ orderBy: { key: "asc" } });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Leave types"
        description="Thin admin CRUD for leave type catalog."
        actions={<LeaveTypeCreateSheet />}
      />
      <div className="grid gap-2">
        {types.map((t) => (
          <Card key={t.id} elevated>
            <CardBody>
              <form action={upsertLeaveTypeAction} className="flex flex-wrap gap-2 items-center text-xs">
                <input type="hidden" name="id" value={t.id} />
                <input type="hidden" name="key" value={t.key} />
                <span className="font-mono font-medium">{t.key}</span>
                <label className="flex items-center gap-1">
                  <input type="checkbox" name="isPaid" defaultChecked={t.isPaid} /> Paid
                </label>
                <label className="flex items-center gap-1">
                  <input type="checkbox" name="halfDayAllowed" defaultChecked={t.halfDayAllowed} /> Half
                </label>
                <label className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    name="documentRequired"
                    defaultChecked={t.documentRequired}
                  />{" "}
                  Doc
                </label>
                <Input
                  name="accrualDaysPerYear"
                  type="number"
                  step="0.5"
                  className="w-24"
                  defaultValue={
                    t.accrualDaysPerYear != null ? String(Number(t.accrualDaysPerYear)) : ""
                  }
                />
                <Button type="submit" size="sm" variant="secondary">
                  Save
                </Button>
              </form>
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );
}
