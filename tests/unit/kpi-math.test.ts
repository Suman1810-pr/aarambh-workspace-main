import { describe, expect, it } from "vitest";
import {
  finalFromMetrics,
  gradeFromScore,
  normaliseHigher,
  reviewScoreFromStars,
} from "@/lib/kpi/math";
import { reviewOverallFromStars } from "@/lib/quality/score";

describe("KPI math helpers", () => {
  it("normalises higher-is-better", () => {
    expect(normaliseHigher(0.5, 0, 1)).toBe(50);
    expect(normaliseHigher(1.2, 0, 1)).toBe(100);
  });

  it("grades scores", () => {
    expect(gradeFromScore(90)).toBe("A+");
    expect(gradeFromScore(85)).toBe("A");
    expect(gradeFromScore(55)).toBe("D");
  });

  it("rescales scored metrics", () => {
    const result = finalFromMetrics([
      { weight: 25, normalised: 100, state: "scored" },
      { weight: 25, normalised: 80, state: "scored" },
      { weight: 50, normalised: 0, state: "insufficient" },
    ]);
    expect(result.finalScore).toBe("90.00");
    expect(result.coveragePct).toBe("50.00");
    expect(result.grade).toBe("A+");
  });

  it("maps review stars to score (C-11)", () => {
    expect(reviewScoreFromStars(4.25)).toBe(85);
    const o = reviewOverallFromStars([5, 4, 4, 4]);
    expect(o.overallStars).toBe("4.25");
    expect(o.overallScore).toBe("85.00");
  });
});
