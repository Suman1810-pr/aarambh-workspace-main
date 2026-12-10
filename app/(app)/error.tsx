"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function AppSegmentError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("[app-error]", error);
  }, [error]);

  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String((error as { digest?: unknown }).digest ?? "")
      : "";

  return (
    <div className="py-10 max-w-lg mx-auto w-full">
      <Card elevated>
        <CardHeader>
          <span className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight text-[var(--danger-fg)]">
            <AlertTriangle className="size-4 shrink-0" strokeWidth={1.5} aria-hidden />
            Something went wrong
          </span>
        </CardHeader>
        <CardBody className="space-y-4 text-sm text-[var(--text-muted)]">
          <p>
            An unexpected error interrupted this page. You can retry loading it or return to your
            dashboard.
          </p>
          {digest ? (
            <p className="font-mono text-xs text-[var(--text-subtle)]">Ref: {digest}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => retry()}>
              Try again
            </Button>
            <Link
              href="/dashboard"
              className="inline-flex h-9 items-center rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-1)] px-3.5 text-sm font-medium text-[var(--text)] no-underline hover:bg-[var(--surface-2)]"
            >
              Dashboard
            </Link>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
