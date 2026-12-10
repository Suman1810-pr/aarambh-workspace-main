import { round2, round2Number } from "@/lib/decimal";

export function clamp01(n: number): number {
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}

export function normaliseHigher(raw: number, min: number, max: number): number {
  if (max === min) return 0;
  return clamp01((raw - min) / (max - min)) * 100;
}

export function normaliseLower(raw: number, min: number, max: number): number {
  if (max === min) return 0;
  return (1 - clamp01((raw - min) / (max - min))) * 100;
}

export type ScoredMetric = {
  weight: number;
  normalised: number;
  state: "scored" | "not_applicable" | "insufficient";
};

export function gradeFromScore(score: number): string {
  const s = round2Number(score);
  if (s >= 90) return "A+";
  if (s >= 80) return "A";
  if (s >= 70) return "B";
  if (s >= 60) return "C";
  return "D";
}

/** Rescale scored metrics only; coverage = sum of their weights. */
export function finalFromMetrics(metrics: ScoredMetric[]): {
  finalScore: string;
  coveragePct: string;
  grade: string;
} {
  const scored = metrics.filter((m) => m.state === "scored");
  const coverage = scored.reduce((a, m) => a + m.weight, 0);
  if (coverage <= 0) {
    return { finalScore: "0.00", coveragePct: "0.00", grade: "D" };
  }
  const final =
    scored.reduce((a, m) => a + m.weight * m.normalised, 0) / coverage;
  const coveragePct = (coverage / metrics.reduce((a, m) => a + m.weight, 0)) * 100;
  return {
    finalScore: round2(final),
    coveragePct: round2(coveragePct),
    grade: gradeFromScore(final),
  };
}

export function reviewScoreFromStars(avgStars: number): number {
  return round2Number(avgStars * 20);
}
