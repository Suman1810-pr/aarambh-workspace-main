"use client";

import "./globals.css";

export default function GlobalError({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen grid place-items-center p-4 bg-[var(--bg)] text-[var(--text)]">
        <div className="w-full max-w-md rounded-[var(--radius-sheet)] border border-[var(--border)] bg-[var(--surface-1)] p-6 shadow-[var(--shadow-2)] space-y-4">
          <h1 className="text-base font-semibold tracking-tight">Application error</h1>
          <p className="text-sm text-[var(--text-muted)]">
            A root layout error occurred. Reload to continue.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="inline-flex h-9 items-center rounded-[var(--radius-control)] bg-[var(--accent)] px-3.5 text-sm font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-hover)]"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
