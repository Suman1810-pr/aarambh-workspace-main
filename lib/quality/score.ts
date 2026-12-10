import { round2 } from "@/lib/decimal";

/** C-11: average stars × 20, kept to 2 decimals. */
export function reviewOverallFromStars(stars: number[]): {
  overallStars: string;
  overallScore: string;
} {
  if (stars.length === 0) {
    throw new Error("At least one criterion star is required");
  }
  const avg = stars.reduce((a, b) => a + b, 0) / stars.length;
  return {
    overallStars: round2(avg),
    overallScore: round2(avg * 20),
  };
}
