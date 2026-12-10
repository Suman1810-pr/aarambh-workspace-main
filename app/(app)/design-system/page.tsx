import { redirect } from "next/navigation";
import { Users } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Pill } from "@/components/ui/pill";
import { GradeBadge } from "@/components/ui/grade-badge";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { EmptyState, ErrorState, DeniedState } from "@/components/ui/feedback";
import { TimerDock } from "@/components/ui/timer-dock";
import { MetricCard } from "@/components/ui/metric-card";
import { OverlaysDemo } from "@/components/design-system/overlays-demo";
import { CreateSheet } from "@/components/layout/create-sheet";

export default async function DesignSystemPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.roleKey !== "super_admin" && user.roleKey !== "management") {
    return (
      <DeniedState
        title="Design system"
        description="Super Admin or Management access required."
      />
    );
  }

  return (
    <>
      <TimerDock demo />

      <div>
        <h1 className="text-[length:var(--text-24)] font-semibold tracking-[var(--tracking-heading)]">
          Design system
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-1.5 max-w-2xl">
          Premium ink-neutral tokens and primitives. Toggle theme; press Ctrl/Cmd+K for the
          command palette.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold tracking-tight">Metric cards</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <MetricCard
            icon={Users}
            label="Active employees"
            value={15}
            delta={<span style={{ color: "var(--success-fg)" }}>+2 this week</span>}
            supporting="Demo value"
          />
          <MetricCard icon={Users} label="Loading" loading />
          <MetricCard icon={Users} label="No data" empty />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Nav badges and Soon</h2>
        <div className="flex flex-wrap items-center gap-3">
          <Pill tone="default">Soon</Pill>
          <span className="inline-flex items-center gap-2 text-sm text-[var(--text-muted)]">
            Approvals
            <span className="min-w-[1.25rem] h-5 px-1.5 rounded-full bg-[var(--surface-3)] text-[10px] font-medium tabular-nums grid place-items-center">
              3
            </span>
          </span>
          <span className="text-xs text-[var(--text-subtle)]">Zero badges are hidden in the shell</span>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Buttons</h2>
        <div className="flex flex-wrap gap-2">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button disabled>Disabled</Button>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Inputs</h2>
        <div className="max-w-sm space-y-2">
          <Input placeholder="Default" />
          <Input placeholder="Disabled" disabled />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Status pills</h2>
        <div className="flex flex-wrap gap-2">
          <Pill>Draft</Pill>
          <Pill tone="success">Approved</Pill>
          <Pill tone="warning">Rework required</Pill>
          <Pill tone="danger">Overdue</Pill>
          <Pill tone="info">In progress</Pill>
          <Pill tone="accent">Submitted</Pill>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Grade badges</h2>
        <div className="flex flex-wrap gap-2">
          <GradeBadge grade="A+" />
          <GradeBadge grade="A" />
          <GradeBadge grade="B" />
          <GradeBadge grade="C" />
          <GradeBadge grade="D" />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Card</h2>
        <Card className="max-w-md">
          <CardHeader>
            <h3 className="text-sm font-medium">Sample card</h3>
          </CardHeader>
          <CardBody className="text-sm text-[var(--text-muted)]">
            Surfaces, borders, and type come from design tokens.
          </CardBody>
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Table</h2>
        <Table>
          <THead>
            <TR>
              <TH>Name</TH>
              <TH>Role</TH>
              <TH>Status</TH>
            </TR>
          </THead>
          <TBody>
            <TR>
              <TD>Anita Mehra</TD>
              <TD>Management</TD>
              <TD>
                <Pill tone="success">Active</Pill>
              </TD>
            </TR>
            <TR>
              <TD>Rohan Deshmukh</TD>
              <TD>Employee</TD>
              <TD>
                <Pill tone="success">Active</Pill>
              </TD>
            </TR>
          </TBody>
        </Table>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Tabs</h2>
        <Tabs
          items={[
            {
              value: "overview",
              label: "Overview",
              content: <p className="text-sm text-[var(--text-muted)]">Overview panel</p>,
            },
            {
              value: "details",
              label: "Details",
              content: <p className="text-sm text-[var(--text-muted)]">Details panel</p>,
            },
            { value: "disabled", label: "Disabled", content: null, disabled: true },
          ]}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Overlays and toasts</h2>
        <OverlaysDemo />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold tracking-tight">Create sheet</h2>
        <p className="text-xs text-[var(--text-muted)] max-w-xl">
          Shared pattern for listing pages: primary toolbar CTA opens a sheet hosting the same
          server-action form.
        </p>
        <CreateSheet title="Demo create" triggerLabel="Open create sheet">
          <p className="text-sm text-[var(--text-muted)]">
            Put create forms here. Field names stay identical to the previous inline forms.
          </p>
          <div className="mt-4">
            <Input placeholder="Sample field" />
          </div>
        </CreateSheet>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Skeleton</h2>
        <div className="max-w-md space-y-3">
          <Skeleton className="h-8 w-40" />
          <SkeletonText lines={3} />
          <Skeleton className="h-10 w-full" />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Empty / error / denied</h2>
        <div className="grid gap-3 lg:grid-cols-3">
          <EmptyState
            title="No employees yet"
            description="Create the first person to get started."
            action={{ href: "/employees/new", label: "New employee" }}
          />
          <ErrorState
            title="Request failed"
            message="Could not load this resource."
            requestId="demo-req-001"
          />
          <DeniedState />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Surfaces</h2>
        <div className="flex flex-wrap gap-2">
          {(
            ["--bg", "--surface-1", "--surface-2", "--surface-3", "--accent", "--accent-2"] as const
          ).map((token) => (
            <div
              key={token}
              title={token}
              className="size-10 rounded-[var(--radius-control)] border border-[var(--border)]"
              style={{ background: `var(${token})` }}
            />
          ))}
        </div>
      </section>
    </>
  );
}
