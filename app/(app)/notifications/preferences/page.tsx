import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { listPreferences } from "@/services/notification/emit";
import { savePreferenceAction } from "@/app/actions/notifications";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";

const EVENTS = [
  "task.assigned",
  "deadline.approaching",
  "deadline.overdue",
  "review.completed",
  "rework.requested",
  "timesheet.approved",
  "timesheet.rejected",
  "leave.decided",
  "attendance.correction",
  "appraisal.published",
  "appraisal.pending",
] as const;

const CHANNELS = ["in_app", "email", "whatsapp"] as const;

export default async function NotificationPreferencesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "notification:manage_self")) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Notification preferences" />
        <EmptyState title="No access" description="You cannot manage notification preferences." />
      </div>
    );
  }

  const prefs = await listPreferences(user.id);
  const map = new Map(prefs.map((p) => [`${p.eventType}:${p.channel}`, p.enabled]));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Notification preferences"
        description="Email and WhatsApp are stubbed; disabling a channel skips outbox enqueue."
      />
      <Card>
        <CardHeader>
          <span className="text-sm font-medium">Event × channel</span>
        </CardHeader>
        <CardBody className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[var(--text-muted)]">
                <th className="py-2">Event</th>
                {CHANNELS.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {EVENTS.map((eventType) => (
                <tr key={eventType} className="border-t border-[var(--border)]/50">
                  <td className="py-2 font-mono">{eventType}</td>
                  {CHANNELS.map((channel) => {
                    const enabled = map.get(`${eventType}:${channel}`) ?? true;
                    return (
                      <td key={channel}>
                        <form action={savePreferenceAction} className="flex items-center gap-1">
                          <input type="hidden" name="eventType" value={eventType} />
                          <input type="hidden" name="channel" value={channel} />
                          <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
                          <Button type="submit" size="sm" variant="secondary">
                            {enabled ? "On" : "Off"}
                          </Button>
                        </form>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>
    </div>
  );
}
