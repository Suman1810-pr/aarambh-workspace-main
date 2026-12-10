export function ActionErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-[var(--radius-control)] border border-[var(--border-danger,var(--border))] bg-[var(--surface-danger,var(--surface-2))] px-3 py-2 text-sm text-[var(--text-danger,var(--text))]"
    >
      {message}
    </div>
  );
}
