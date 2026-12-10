import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import {
  canSeeMgmtHome,
  getEmployeeHome,
  getMgmtHome,
} from "@/services/dashboard/home";
import { HomeMgmt } from "@/components/dashboard/home-mgmt";
import { HomeEmployee } from "@/components/dashboard/home-employee";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { COMPANY_TZ } from "@/lib/time/segments";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const hello = new Date().toLocaleDateString("en-IN", {
    timeZone: COMPANY_TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const displayName = user.displayName ?? user.roleKey;

  if (canSeeMgmtHome(user)) {
    const data = await getMgmtHome(user);
    return <HomeMgmt data={data} displayName={displayName} hello={hello} />;
  }

  if (user.employeeId) {
    const data = await getEmployeeHome(user);
    if (data) {
      return <HomeEmployee data={data} displayName={displayName} hello={hello} />;
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Dashboard" description={hello} />
      <Card elevated>
        <CardBody className="grid gap-3 sm:grid-cols-2">
          <Link
            href="/tasks"
            className="rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-0)] p-4 no-underline hover:bg-[var(--surface-2)]"
          >
            <div className="text-sm font-semibold text-[var(--text)]">Tasks</div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Open the task workspace</p>
          </Link>
          <Link
            href="/projects"
            className="rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-0)] p-4 no-underline hover:bg-[var(--surface-2)]"
          >
            <div className="text-sm font-semibold text-[var(--text)]">Projects</div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Browse work containers</p>
          </Link>
        </CardBody>
      </Card>
    </div>
  );
}
