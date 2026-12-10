import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { listDepartments } from "@/services/org/department";
import { listProjects } from "@/services/project/crud";
import { listCategories } from "@/services/task/crud";
import { createTaskAction } from "@/app/actions/tasks";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";

export default async function NewTaskPage({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "task:create")) redirect("/tasks");

  const sp = await searchParams;
  const departments = await listDepartments(user);
  const projects = await listProjects(user);
  const categories = await listCategories(user);
  const canSubmit = departments.length > 0 && categories.length > 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="New task" description="Creates a task in New status." />
      <Card className="max-w-xl">
        <CardHeader>
          <h2 className="text-sm font-medium">Details</h2>
        </CardHeader>
        <CardBody>
          {!canSubmit ? (
            <EmptyState
              title="Cannot create a task yet"
              description={
                departments.length === 0
                  ? "Add a department before creating tasks."
                  : "Add at least one task category before creating tasks."
              }
              action={
                departments.length === 0
                  ? { href: "/departments", label: "Departments" }
                  : { href: "/settings", label: "Settings" }
              }
            />
          ) : (
            <form action={createTaskAction} className="flex flex-col gap-3">
              <label className="text-sm flex flex-col gap-1">
                Title
                <Input name="title" required maxLength={255} />
              </label>
              <label className="text-sm flex flex-col gap-1">
                Description
                <textarea
                  name="description"
                  className="min-h-20 rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-1)] px-2 py-1.5 text-sm"
                />
              </label>
              <label className="text-sm flex flex-col gap-1">
                Department
                <select
                  name="departmentId"
                  required
                  className="h-8 rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-1)] px-2 text-sm"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm flex flex-col gap-1">
                Project
                <select
                  name="projectId"
                  defaultValue={sp.projectId ?? ""}
                  className="h-8 rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-1)] px-2 text-sm"
                >
                  <option value="">None</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm flex flex-col gap-1">
                Category
                <select
                  name="categoryId"
                  required
                  className="h-8 rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-1)] px-2 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm flex flex-col gap-1">
                Priority
                <select
                  name="priority"
                  defaultValue="medium"
                  className="h-8 rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-1)] px-2 text-sm"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </label>
              <Button type="submit">Create task</Button>
            </form>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
