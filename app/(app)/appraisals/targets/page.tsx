import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { prisma } from "@/lib/prisma";
import { approveTargetAction } from "@/app/actions/appraisal";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/ui/pill";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";
import { humanizeStatus } from "@/lib/format/status";
import { ProposeTargetSheet } from "@/components/appraisal/propose-target-sheet";

export default async function TargetsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "kpi:configure") && !can(user, "appraisal:calculate")) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="KPI targets" />
        <EmptyState title="No access" description="Target management requires permission." />
      </div>
    );
  }

  const [employees, defs, targets] = await Promise.all([
    prisma.employee.findMany({
      where: { status: "active", deletedAt: null },
      orderBy: { fullName: "asc" },
    }),
    prisma.kPIDefinition.findMany({ where: { isActive: true }, orderBy: { key: "asc" } }),
    prisma.kPITarget.findMany({
      include: { employee: true, kpiDefinition: true },
      orderBy: [{ periodMonth: "desc" }, { revisionNo: "desc" }],
      take: 50,
    }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="KPI targets"
        description="Propose and approve targets before the month; locked at calculate/month start."
        actions={
          <ProposeTargetSheet
            employees={employees.map((e) => ({ id: e.id, fullName: e.fullName }))}
            defs={defs.map((d) => ({ id: d.id, name: d.name }))}
          />
        }
      />

      <Card elevated>
        <CardHeader>
          <span className="text-sm font-semibold tracking-tight">Recent targets</span>
        </CardHeader>
        <CardBody className="space-y-2 text-sm">
          {targets.map((t) => (
            <div key={t.id} className="flex flex-wrap justify-between gap-2 items-center">
              <span>
                {t.employee.fullName} · {t.kpiDefinition.key} · {t.periodMonth} ·{" "}
                {String(t.baseValue)} (r{t.revisionNo})
              </span>
              <span className="flex gap-2 items-center">
                <Pill>{humanizeStatus(t.status)}</Pill>
                {t.status === "proposed" ? (
                  <form action={approveTargetAction}>
                    <input type="hidden" name="id" value={t.id} />
                    <Button type="submit" size="sm">
                      Approve
                    </Button>
                  </form>
                ) : null}
              </span>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
