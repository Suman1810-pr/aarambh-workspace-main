import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";

const LINKS = [
  {
    href: "/settings/attendance",
    title: "Working hours & attendance policy",
    desc: "Policies, holidays, special working days.",
    show: (u: Parameters<typeof can>[0]) => can(u, "policy:manage"),
  },
  {
    href: "/settings/leave-types",
    title: "Leave types",
    desc: "Configure leave type keys and accrual.",
    show: (u: Parameters<typeof can>[0]) => can(u, "policy:manage"),
  },
  {
    href: "/settings/time-categories",
    title: "Time categories",
    desc: "Manage productive / non-task categories.",
    show: (u: Parameters<typeof can>[0]) => can(u, "time_category:manage"),
  },
  {
    href: "/settings/kpi",
    title: "KPI weights & grades",
    desc: "Weight sets and grade thresholds.",
    show: (u: Parameters<typeof can>[0]) => can(u, "kpi:configure"),
  },
  {
    href: "/settings/users",
    title: "User accounts & passwords",
    desc: "Super Admin password access for any role and employee.",
    show: (u: Parameters<typeof can>[0]) => can(u, "user:password_reset"),
  },
  {
    href: "/settings/password",
    title: "Change password",
    desc: "Update your own sign-in password.",
    show: (u: Parameters<typeof can>[0]) => can(u, "profile:update", { isSelf: true }),
  },
  {
    href: "/notifications/preferences",
    title: "Notification preferences",
    desc: "Per-event channel toggles.",
    show: (u: Parameters<typeof can>[0]) => can(u, "notification:manage_self"),
  },
];

export default async function SettingsHubPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const items = LINKS.filter((l) => l.show(user));
  if (items.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Settings" />
        <EmptyState title="No settings" description="You do not have configuration permissions." />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Settings"
        description="Policy, categories, KPI, and notification configuration."
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((l) => (
          <Link key={l.href} href={l.href} className="no-underline group">
            <Card
              elevated
              className="h-full transition-shadow duration-[var(--dur-fast)] group-hover:shadow-[var(--shadow-2)]"
            >
              <CardHeader>
                <span className="text-sm font-semibold tracking-tight">{l.title}</span>
              </CardHeader>
              <CardBody>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">{l.desc}</p>
              </CardBody>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
