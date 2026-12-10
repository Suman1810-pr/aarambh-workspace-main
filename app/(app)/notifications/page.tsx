import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { listNotifications } from "@/services/notification/emit";
import { markAllReadAction, markReadAction } from "@/app/actions/notifications";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";

export default async function NotificationsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "notification:read")) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Notifications" />
        <EmptyState title="No access" description="Notification permission required." />
      </div>
    );
  }

  const rows = await listNotifications(user.id, { take: 100 });
  const unread = rows.filter((r) => !r.readAt).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Notifications"
        description={
          <>
            {unread} unread · <Link href="/notifications/preferences">Preferences</Link>
          </>
        }
        actions={
          unread > 0 ? (
            <form action={markAllReadAction}>
              <Button type="submit" size="sm" variant="secondary">
                Mark all read
              </Button>
            </form>
          ) : null
        }
      />

      {rows.length === 0 ? (
        <EmptyState title="Inbox empty" description="You will see task, leave, and appraisal alerts here." />
      ) : (
        <Card elevated className="overflow-hidden">
          <CardBody className="p-0 divide-y divide-[var(--border)]">
            {rows.map((n) => (
              <div
                key={n.id}
                className={`flex flex-wrap items-start justify-between gap-3 px-4 py-3 ${
                  n.readAt ? "opacity-70" : "bg-[var(--surface-0)]"
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium">{n.title}</div>
                  <div className="text-xs text-[var(--text-muted)] font-mono mt-0.5">
                    {n.type} · {n.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                  </div>
                  {n.link ? (
                    <Link href={n.link} className="text-xs text-[var(--accent-text)] mt-1 inline-block">
                      Open
                    </Link>
                  ) : null}
                </div>
                {!n.readAt ? (
                  <form action={markReadAction}>
                    <input type="hidden" name="id" value={n.id} />
                    <Button type="submit" size="sm" variant="secondary">
                      Mark read
                    </Button>
                  </form>
                ) : null}
              </div>
            ))}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
