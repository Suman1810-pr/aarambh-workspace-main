import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { REPORT_META, canAccessReport } from "@/services/reports/catalog";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";

export default async function ReportsHubPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const available = REPORT_META.filter((r) => canAccessReport(user, r.key));
  if (available.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Reports" />
        <EmptyState title="No access" description="You do not have report permissions." />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Reports"
        description="Preview and export operational, quality, and performance reports."
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {available.map((r) => (
          <Link key={r.key} href={r.href} className="no-underline group">
            <Card
              elevated
              className="h-full transition-shadow duration-[var(--dur-fast)] group-hover:shadow-[var(--shadow-2)]"
            >
              <CardHeader>
                <span className="text-sm font-semibold tracking-tight">{r.title}</span>
              </CardHeader>
              <CardBody>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">{r.description}</p>
              </CardBody>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
