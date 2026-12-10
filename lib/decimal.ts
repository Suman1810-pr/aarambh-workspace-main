/**
 * Half-up rounding to 2 decimal places for hours and scores.
 * Application-enforced because SQLite does not enforce Decimal(7,2).
 */
export function round2(value: number | string): string {
  const n = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(n)) {
    throw new Error(`Cannot round non-finite value: ${value}`);
  }
  const scaled = n * 100;
  const rounded = scaled >= 0 ? Math.floor(scaled + 0.5) : Math.ceil(scaled - 0.5);
  return (rounded / 100).toFixed(2);
}

export function round2Number(value: number | string): number {
  return Number(round2(value));
}

/** Half-up rounding to 4 decimal places for raw KPI values. */
export function round4(value: number | string): string {
  const n = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(n)) {
    throw new Error(`Cannot round non-finite value: ${value}`);
  }
  const scaled = n * 10_000;
  const rounded = scaled >= 0 ? Math.floor(scaled + 0.5) : Math.ceil(scaled - 0.5);
  return (rounded / 10_000).toFixed(4);
}

export function round4Number(value: number | string): number {
  return Number(round4(value));
}
