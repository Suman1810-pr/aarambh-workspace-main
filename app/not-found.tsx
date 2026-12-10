import Link from "next/link";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { BrandLogo } from "@/components/layout/brand-logo";

export default function NotFound() {
  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg)] text-[var(--text)]">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <BrandLogo className="h-9 w-auto" />
        </div>
        <Card elevated>
          <CardHeader>
            <div className="space-y-1">
              <div className="font-mono text-xs uppercase tracking-wide text-[var(--text-subtle)]">
                404 · Not found
              </div>
              <h1 className="text-base font-semibold tracking-tight">
                Page or record not found
              </h1>
            </div>
          </CardHeader>
          <CardBody className="space-y-4 text-sm text-[var(--text-muted)]">
            <p>
              The page you requested does not exist, was moved, or you do not have access to view
              it.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/dashboard"
                className="inline-flex h-9 items-center rounded-[var(--radius-control)] bg-[var(--accent)] px-3.5 text-sm font-medium text-[var(--text-on-accent)] no-underline hover:bg-[var(--accent-hover)]"
              >
                Go to Dashboard
              </Link>
              <Link
                href="/tasks"
                className="inline-flex h-9 items-center rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-1)] px-3.5 text-sm font-medium text-[var(--text)] no-underline hover:bg-[var(--surface-2)]"
              >
                Browse Tasks
              </Link>
            </div>
          </CardBody>
        </Card>
      </div>
    </main>
  );
}
