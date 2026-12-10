import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getProject } from "@/services/project/crud";
import { AppError } from "@/lib/errors";
import { healthLabel } from "@/lib/work/project-health";

export default async function ProjectPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;

  let project;
  try {
    project = await getProject(user, id);
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  }

  return (
    <div className="print:p-0 p-6 max-w-3xl mx-auto bg-[var(--surface-1)] text-[var(--text)]">
      <h1 className="text-2xl font-semibold tracking-tight">{project.name}</h1>
      <p className="text-sm text-[var(--text-muted)] font-mono mt-1">
        {project.code} · {project.type} · {project.status}
      </p>
      <dl className="mt-6 grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-2 text-sm break-words">
        <dt className="text-[var(--text-muted)]">Department</dt>
        <dd>{project.department.name}</dd>
        <dt className="text-[var(--text-muted)]">Owner</dt>
        <dd>{project.owner.fullName}</dd>
        <dt className="text-[var(--text-muted)]">Health</dt>
        <dd>{healthLabel(project.health.health)}</dd>
        <dt className="text-[var(--text-muted)]">Open / overdue</dt>
        <dd className="font-mono tabular-nums">
          {project.health.open} / {project.health.overdue}
        </dd>
      </dl>
      <h2 className="mt-8 text-sm font-semibold">Tasks</h2>
      <div className="overflow-x-auto">
        <table className="mt-2 w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-[var(--text-muted)]">
              <th className="py-1 pr-2">Code</th>
              <th className="py-1 pr-2">Title</th>
              <th className="py-1">Status</th>
            </tr>
          </thead>
          <tbody>
            {project.tasks.map((t) => (
              <tr key={t.id} className="border-b border-[var(--border)]">
                <td className="py-1 pr-2 font-mono text-xs">{t.code}</td>
                <td className="py-1 pr-2">{t.title}</td>
                <td className="py-1">{t.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
