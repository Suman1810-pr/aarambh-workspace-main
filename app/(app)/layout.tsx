import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { AppShell } from "@/components/layout/app-shell";
import { getActiveTimer } from "@/services/timer/crud";
import { listMyDayTasks } from "@/services/task/crud";
import { toDockSession } from "@/lib/time/dock-session";
import { getNavBadges } from "@/lib/nav-badges";
import { SIDEBAR_COOKIE } from "@/lib/nav";
import { readActionErrorFlash } from "@/lib/actions/flash";
import { ActionErrorBanner } from "@/components/ui/action-error-banner";
import { listNotifications } from "@/services/notification/emit";
import { can } from "@/lib/permissions/can";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");

  let activeTimer = null;
  let switchTasks: { id: string; title: string }[] = [];
  if (user.employeeId) {
    try {
      const session = await getActiveTimer(user);
      if (session) {
        activeTimer = {
          ...toDockSession(session),
          hasExceptionGrant: Boolean(session.exceptionGrantedById),
        };
      }
      const tasks = await listMyDayTasks(user);
      switchTasks = tasks.map((t) => ({ id: t.id, title: t.title }));
    } catch {
      activeTimer = null;
    }
  }

  let badges: Awaited<ReturnType<typeof getNavBadges>> = {};
  try {
    badges = await getNavBadges(user);
  } catch {
    badges = {};
  }

  const jar = await cookies();
  const initialCollapsed = jar.get(SIDEBAR_COOKIE)?.value === "1";
  const actionError = await readActionErrorFlash();

  let notifications: {
    id: string;
    title: string;
    createdLabel: string;
    link: string | null;
    read: boolean;
  }[] = [];
  if (can(user, "notification:read")) {
    try {
      const rows = await listNotifications(user.id, { take: 8 });
      notifications = rows.map((n) => ({
        id: n.id,
        title: n.title,
        createdLabel: n.createdAt.toISOString().slice(0, 16).replace("T", " "),
        link: n.link,
        read: Boolean(n.readAt),
      }));
    } catch {
      notifications = [];
    }
  }

  return (
    <AppShell
      user={user}
      roleLabel={user.roleName ?? user.roleKey}
      userName={user.displayName ?? user.roleKey}
      activeTimer={activeTimer}
      switchTasks={switchTasks}
      badges={badges}
      initialCollapsed={initialCollapsed}
      notifications={notifications}
    >
      {actionError ? <ActionErrorBanner message={actionError} /> : null}
      {children}
    </AppShell>
  );
}
