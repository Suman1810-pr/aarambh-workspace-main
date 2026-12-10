import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { listProjects } from "@/services/project/crud";
import { listDepartments } from "@/services/org/department";
import { listEmployees } from "@/services/employee/crud";
import { Pill } from "@/components/ui/pill";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/feedback";
import { healthLabel, healthTone } from "@/lib/work/project-health";
import { PageHeader } from "@/components/layout/page-header";
import { humanizeStatus, taskStatusTone } from "@/lib/format/status";
import { ProjectCreateSheet } from "@/components/work/project-create-sheet";

export default async function ProjectsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "project:read")) redirect("/dashboard");

  const projects = await listProjects(user);
  const canCreate = can(user, "project:create");
  const departments = canCreate ? await listDepartments(user) : [];
  const employees = canCreate ? await listEmployees(user) : [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Projects"
        description="Client and internal work containers."
        actions={
          canCreate && departments.length > 0 && employees.length > 0 ? (
            <ProjectCreateSheet
              departments={departments.map((d) => ({ id: d.id, name: d.name }))}
              employees={employees.map((e) => ({ id: e.id, fullName: e.fullName }))}
            />
          ) : null
        }
      />

      {projects.length === 0 ? (
        <EmptyState
          title="No projects yet"
          description="Create a project to group tasks."
        />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Code</TH>
              <TH>Name</TH>
              <TH>Type</TH>
              <TH>Status</TH>
              <TH>Health</TH>
              <TH>Department</TH>
              <TH>Tasks</TH>
            </TR>
          </THead>
          <TBody>
            {projects.map((p) => (
              <TR key={p.id}>
                <TD className="font-mono text-xs">{p.code}</TD>
                <TD>
                  <Link href={`/projects/${p.id}`} className="font-medium">
                    {p.name}
                  </Link>
                </TD>
                <TD className="capitalize">{p.type}</TD>
                <TD>
                  <Pill tone={taskStatusTone(p.status)}>{humanizeStatus(p.status)}</Pill>
                </TD>
                <TD>
                  <Pill tone={healthTone(p.health.health)}>
                    {healthLabel(p.health.health)}
                  </Pill>
                </TD>
                <TD>{p.department.name}</TD>
                <TD className="font-mono tabular-nums">{p._count.tasks}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </div>
  );
}
