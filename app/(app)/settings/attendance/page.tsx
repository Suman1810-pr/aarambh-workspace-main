import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import {
  listPolicies,
  listHolidays,
  listSpecialWorkingDays,
} from "@/services/attendance/policy";
import {
  createPolicyAction,
  upsertHolidayAction,
  deleteHolidayAction,
  upsertSpecialDayAction,
  deleteSpecialDayAction,
} from "@/app/actions/attendance";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/feedback";
import { Pill } from "@/components/ui/pill";
import { PageHeader } from "@/components/layout/page-header";

export default async function AttendanceSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "policy:manage")) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Attendance settings" />
        <EmptyState title="No access" description="policy:manage required." />
      </div>
    );
  }

  const [policies, holidays, specials] = await Promise.all([
    listPolicies(user),
    listHolidays(user),
    listSpecialWorkingDays(user),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Attendance settings"
        description="Versioned policy, holidays, and special working days."
      />

      <Card>
        <CardHeader>
          <span className="text-sm font-medium">Policy versions</span>
        </CardHeader>
        <CardBody className="space-y-3 text-sm">
          {policies.map((p) => (
            <div key={p.id} className="flex flex-wrap gap-2 items-center">
              <Pill>v{p.version}</Pill>
              <span>
                {p.effectiveFrom.toISOString().slice(0, 10)}
                {p.effectiveTo ? ` → ${p.effectiveTo.toISOString().slice(0, 10)}` : " → open"}
              </span>
              <span className="text-[var(--text-muted)]">
                {p.startTime}–{p.endTime} · grace {p.graceMinutes}m · break {p.breakMinutes}m ·
                half ≤ {String(p.halfDayThresholdHours)}h
              </span>
            </div>
          ))}

          <form action={createPolicyAction} className="grid gap-2 md:grid-cols-3 pt-3 border-t border-[var(--border)]">
            <Input name="effectiveFrom" type="date" required aria-label="Effective from" />
            <Input name="startTime" defaultValue="09:30" aria-label="Start time" />
            <Input name="endTime" defaultValue="18:00" aria-label="End time" />
            <Input name="graceMinutes" type="number" defaultValue={15} aria-label="Grace" />
            <Input name="breakMinutes" type="number" defaultValue={30} aria-label="Break" />
            <Input
              name="halfDayThresholdHours"
              type="number"
              step="0.5"
              defaultValue={4}
              aria-label="Half day threshold"
            />
            <Input name="expectedHours" type="number" step="0.5" defaultValue={8} aria-label="Expected hours" />
            <Input name="weekdays" defaultValue="1,2,3,4,5,6" aria-label="Weekdays" />
            <Button type="submit" className="w-fit">
              Create new version
            </Button>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <span className="text-sm font-medium">Holidays</span>
        </CardHeader>
        <CardBody className="space-y-2 text-sm">
          {holidays.map((h) => (
            <div key={h.id} className="flex justify-between gap-2">
              <span>
                {h.holidayDate.toISOString().slice(0, 10)} · {h.name}
                {h.isOptional ? " (optional)" : ""}
              </span>
              <form action={deleteHolidayAction}>
                <input type="hidden" name="id" value={h.id} />
                <Button type="submit" size="sm" variant="danger">
                  Delete
                </Button>
              </form>
            </div>
          ))}
          <form action={upsertHolidayAction} className="flex flex-wrap gap-2 pt-2">
            <Input name="holidayDate" type="date" required aria-label="Holiday date" />
            <Input name="name" required placeholder="Name" aria-label="Holiday name" />
            <label className="text-xs flex items-center gap-1">
              <input type="checkbox" name="isOptional" /> Optional
            </label>
            <Button type="submit" size="sm">
              Add
            </Button>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <span className="text-sm font-medium">Special working days</span>
        </CardHeader>
        <CardBody className="space-y-2 text-sm">
          {specials.map((s) => (
            <div key={s.id} className="flex justify-between gap-2">
              <span>
                {s.workDate.toISOString().slice(0, 10)}
                {s.note ? ` · ${s.note}` : ""}
              </span>
              <form action={deleteSpecialDayAction}>
                <input type="hidden" name="id" value={s.id} />
                <Button type="submit" size="sm" variant="danger">
                  Delete
                </Button>
              </form>
            </div>
          ))}
          <form action={upsertSpecialDayAction} className="flex flex-wrap gap-2 pt-2">
            <Input name="workDate" type="date" required aria-label="Work date" />
            <Input name="note" placeholder="Note" aria-label="Note" />
            <Button type="submit" size="sm">
              Add
            </Button>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
