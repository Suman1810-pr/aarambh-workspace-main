import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { prisma } from "@/lib/prisma";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Pill } from "@/components/ui/pill";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";

export default async function KpiSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "kpi:configure")) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="KPI settings" />
        <EmptyState title="No access" description="kpi:configure required." />
      </div>
    );
  }

  const [defs, sets, kras, grades] = await Promise.all([
    prisma.kPIDefinition.findMany({ orderBy: { key: "asc" } }),
    prisma.kPIWeightSet.findMany({
      include: { items: { include: { kpiDefinition: true } }, department: true },
      orderBy: { version: "desc" },
    }),
    prisma.kRA.findMany({ include: { department: true }, orderBy: { title: "asc" } }),
    prisma.systemSetting.findMany({ where: { key: { startsWith: "kpi." } } }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="KPI settings"
        description="Definitions, versioned weight sets (must total 100), KRAs, grade thresholds."
      />

      <Card elevated>
        <CardHeader>
          <span className="text-sm font-semibold tracking-tight">Definitions</span>
        </CardHeader>
        <CardBody className="space-y-2 text-sm">
          {defs.map((d) => (
            <div key={d.id} className="flex flex-wrap gap-2">
              <span className="font-medium">{d.name}</span>
              <Pill>{d.key}</Pill>
              <span className="text-[var(--text-muted)]">
                slot {d.slot} · {d.direction} · [{String(d.normMin)}, {String(d.normMax)}]
              </span>
            </div>
          ))}
        </CardBody>
      </Card>

      <Card elevated>
        <CardHeader>
          <span className="text-sm font-semibold tracking-tight">Weight sets</span>
        </CardHeader>
        <CardBody className="space-y-4 text-sm">
          {sets.map((s) => {
            const total = s.items.reduce((a, i) => a + Number(i.weight), 0);
            return (
              <div key={s.id} className="border-b border-[var(--border)] pb-3">
                <div className="flex gap-2 items-center">
                  <span className="font-medium">{s.name}</span>
                  <Pill>v{s.version}</Pill>
                  {s.department ? <span>{s.department.name}</span> : <span>Global</span>}
                  <span
                    className={
                      total === 100 ? "text-[var(--success-fg)]" : "text-[var(--danger-fg)]"
                    }
                  >
                    Σ {total.toFixed(2)}
                  </span>
                </div>
                <ul className="mt-1 text-[var(--text-muted)]">
                  {s.items.map((i) => (
                    <li key={i.id}>
                      {i.kpiDefinition.key}: {String(i.weight)}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </CardBody>
      </Card>

      <Card elevated>
        <CardHeader>
          <span className="text-sm font-semibold tracking-tight">KRAs</span>
        </CardHeader>
        <CardBody className="space-y-2 text-sm">
          {kras.map((k) => (
            <div key={k.id}>
              {k.title} · {k.department.name}
              {!k.isActive ? " (inactive)" : ""}
            </div>
          ))}
        </CardBody>
      </Card>

      <Card elevated>
        <CardHeader>
          <span className="text-sm font-semibold tracking-tight">Grade bands (defaults)</span>
        </CardHeader>
        <CardBody className="text-sm text-[var(--text-muted)]">
          <p>A+ ≥ 90 · A ≥ 80 · B ≥ 70 · C ≥ 60 · D &lt; 60</p>
          <ul className="mt-2">
            {grades.map((g) => (
              <li key={g.key}>
                {g.key} = {JSON.stringify(g.value)}
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </div>
  );
}
