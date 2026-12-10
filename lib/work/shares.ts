import { round2Number } from "@/lib/decimal";

/** Contribution shares must total 1.00 within 0.0001. */
export function sharesTotalOne(
  shares: number[],
  epsilon = 0.0001,
): boolean {
  const sum = shares.reduce((a, b) => a + b, 0);
  return Math.abs(sum - 1) <= epsilon;
}

export function parseShare(value: string | number): number {
  return round2Number(typeof value === "string" ? Number(value) : value);
}
