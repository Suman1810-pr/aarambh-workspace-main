import { finalFromMetrics, type ScoredMetric } from "@/lib/kpi/math";
import { round2Number } from "@/lib/decimal";
import {
  calcTargetAchievement,
  calcWorkQuality,
  calcDeadlineAdherence,
  calcTimesheetCompliance,
  calcEstimationAccuracy,
  calcEmployeeRework,
  calcManagerRating,
  finalizeLeaves,
  proRatedTarget,
  type CreditedTaskInput,
} from "@/lib/kpi/metrics";

const DEFAULT_TOTAL_WEIGHT = 100;
const COVERAGE_THRESHOLD = 70;

export type FixtureResult = {
  finalScore: string;
  coveragePct: string;
  grade: string;
  needsManualReview: boolean;
};

function withTotal(
  metrics: ScoredMetric[],
  totalWeight = DEFAULT_TOTAL_WEIGHT,
): FixtureResult {
  const padded = [...metrics];
  const used = padded.reduce((a, m) => a + m.weight, 0);
  if (used < totalWeight) {
    padded.push({
      weight: totalWeight - used,
      normalised: 0,
      state: "insufficient",
    });
  }
  const base = finalFromMetrics(padded);
  return {
    ...base,
    needsManualReview: round2Number(base.coveragePct) < COVERAGE_THRESHOLD,
  };
}

/** KPI-SPEC §9 Fixture 1A — no tasks, target 120 set. */
export function fixture1A(): FixtureResult {
  return withTotal([
    { weight: 25, normalised: 0, state: "scored" },
    { weight: 25, normalised: 0, state: "insufficient" },
    { weight: 20, normalised: 0, state: "insufficient" },
    { weight: 7.5, normalised: 100, state: "scored" },
    { weight: 7.5, normalised: 0, state: "insufficient" },
    { weight: 10, normalised: 0, state: "insufficient" },
    { weight: 5, normalised: 75, state: "scored" },
  ]);
}

/** KPI-SPEC §9 Fixture 1B — no tasks, no target. */
export function fixture1B(): FixtureResult {
  return withTotal([
    { weight: 25, normalised: 0, state: "not_applicable" },
    { weight: 25, normalised: 0, state: "insufficient" },
    { weight: 20, normalised: 0, state: "insufficient" },
    { weight: 7.5, normalised: 100, state: "scored" },
    { weight: 7.5, normalised: 0, state: "insufficient" },
    { weight: 10, normalised: 0, state: "insufficient" },
    { weight: 5, normalised: 75, state: "scored" },
  ]);
}

function runLeaves(
  tasks: CreditedTaskInput[],
  opts: {
    baseTarget: number;
    availableDays: number;
    workingDays: number;
    submittedDays: number;
    rating: number | null;
    /** Override achievement denominator (e.g. contrast without leave pro-rate). */
    forceProRatedTarget?: number;
    rework: {
      tasksReviewed: number;
      empCausedCycles: number;
      empCausedHours: number;
      shareAdjEstOfReviewed: number;
    };
    weights?: {
      target: number;
      quality: number;
      deadline: number;
      compliance: number;
      estimation: number;
      rework: number;
      communication: number;
    };
  },
): FixtureResult {
  const w = opts.weights ?? {
    target: 25,
    quality: 25,
    deadline: 20,
    compliance: 7.5,
    estimation: 7.5,
    rework: 10,
    communication: 5,
  };
  const pr =
    opts.forceProRatedTarget ??
    proRatedTarget(opts.baseTarget, opts.availableDays, opts.workingDays);
  const leaves = [
    calcTargetAchievement({ tasks, proRatedTarget: pr, weight: w.target }),
    calcWorkQuality({ tasks, weight: w.quality }),
    calcDeadlineAdherence({ tasks, weight: w.deadline }),
    calcTimesheetCompliance({
      availableDays: opts.availableDays,
      submittedDays: opts.submittedDays,
      weight: w.compliance,
    }),
    calcEstimationAccuracy({ tasks, weight: w.estimation }),
    calcEmployeeRework({ rework: opts.rework, weight: w.rework }),
    calcManagerRating({ rating: opts.rating, weight: w.communication }),
  ];
  const r = finalizeLeaves(leaves);
  return {
    finalScore: r.finalScore,
    coveragePct: r.coveragePct,
    grade: r.grade,
    needsManualReview: r.needsManualReview,
  };
}

function task(
  id: string,
  est: number,
  cx: number,
  q: number,
  onTime: boolean,
  act: number,
  share = 1,
  effectiveEstimate?: number,
): CreditedTaskInput {
  return {
    taskId: id,
    originalEstHours: est,
    complexityMultiplier: cx,
    share,
    qualityScore: q,
    onTime,
    countedActualHours: act,
    effectiveEstimate: effectiveEstimate ?? est * share,
  };
}

/** Fixture 2 — leave-heavy → 88.37 A */
export function fixture2(): FixtureResult {
  return runLeaves(
    [
      task("T1", 16, 1, 80, true, 18),
      task("T2", 20, 1.5, 100, true, 20),
      task("T3", 8, 0.75, 80, false, 6),
    ],
    {
      baseTarget: 120,
      availableDays: 12,
      workingDays: 24,
      submittedDays: 12,
      rating: 4,
      rework: {
        tasksReviewed: 3,
        empCausedCycles: 0,
        empCausedHours: 0,
        shareAdjEstOfReviewed: 44,
      },
    },
  );
}

/** Without pro-rate (achievement vs 120) for fixture 2 contrast — other leaves unchanged */
export function fixture2WithoutProrate(): FixtureResult {
  return runLeaves(
    [
      task("T1", 16, 1, 80, true, 18),
      task("T2", 20, 1.5, 100, true, 20),
      task("T3", 8, 0.75, 80, false, 6),
    ],
    {
      baseTarget: 120,
      availableDays: 12,
      workingDays: 24,
      submittedDays: 12,
      forceProRatedTarget: 120,
      rating: 4,
      rework: {
        tasksReviewed: 3,
        empCausedCycles: 0,
        empCausedHours: 0,
        shareAdjEstOfReviewed: 44,
      },
    },
  );
}

/** Fixture 3 — mid-month joiner → 77.63 B */
export function fixture3(): FixtureResult {
  return runLeaves(
    [
      task("T1", 12, 1, 80, true, 12),
      task("T2", 16, 1, 60, true, 20),
      task("T3", 10, 1.5, 80, true, 9),
    ],
    {
      baseTarget: 120,
      availableDays: 13,
      workingDays: 24,
      submittedDays: 12,
      rating: null,
      rework: {
        tasksReviewed: 3,
        empCausedCycles: 1,
        empCausedHours: 3,
        shareAdjEstOfReviewed: 38,
      },
    },
  );
}

/** Fixture 4 — long hours low quality → 58.04 D */
export function fixture4(): FixtureResult {
  return runLeaves(
    [
      task("T1", 30, 1.5, 40, false, 55),
      task("T2", 24, 1, 60, true, 40),
      task("T3", 20, 1, 40, false, 38),
      task("T4", 16, 1, 60, true, 30),
      task("T5", 12, 0.75, 60, true, 20),
    ],
    {
      baseTarget: 120,
      availableDays: 24,
      workingDays: 24,
      submittedDays: 24,
      rating: 3,
      rework: {
        tasksReviewed: 5,
        empCausedCycles: 4,
        empCausedHours: 36,
        shareAdjEstOfReviewed: 102,
      },
    },
  );
}

/** Fixture 5 — client-caused rework excluded → 96.97 A+ */
export function fixture5Correct(): FixtureResult {
  return runLeaves(
    [
      task("T1", 40, 1.5, 100, true, 38),
      task("T2", 30, 1, 80, true, 33),
      task("T3", 24, 1, 80, true, 24),
      task("T4", 10, 0.75, 100, true, 9),
    ],
    {
      baseTarget: 120,
      availableDays: 24,
      workingDays: 24,
      submittedDays: 24,
      rating: 5,
      rework: {
        tasksReviewed: 4,
        empCausedCycles: 0,
        empCausedHours: 0,
        shareAdjEstOfReviewed: 104,
      },
    },
  );
}

/** Fixture 5 wrong attribution contrast → ~87.31 */
export function fixture5WrongAttribution(): FixtureResult {
  // T2 late if original deadline used; T1 counted actual includes 10 rework hours (48)
  return runLeaves(
    [
      task("T1", 40, 1.5, 100, true, 48),
      task("T2", 30, 1, 80, false, 33),
      task("T3", 24, 1, 80, true, 24),
      task("T4", 10, 0.75, 100, true, 9),
    ],
    {
      baseTarget: 120,
      availableDays: 24,
      workingDays: 24,
      submittedDays: 24,
      rating: 5,
      rework: {
        tasksReviewed: 4,
        empCausedCycles: 1,
        empCausedHours: 10,
        shareAdjEstOfReviewed: 104,
      },
    },
  );
}

/** Fixture 6 Nov — T4 excluded (approved Dec) → 92.28 A+ */
export function fixture6November(): FixtureResult {
  return runLeaves(
    [
      task("T1", 30, 1, 80, true, 30),
      task("T2", 40, 1.5, 80, true, 44),
      task("T3", 20, 1, 100, true, 18),
    ],
    {
      baseTarget: 120,
      availableDays: 24,
      workingDays: 24,
      submittedDays: 24,
      rating: 4,
      rework: {
        tasksReviewed: 3,
        empCausedCycles: 0,
        empCausedHours: 0,
        shareAdjEstOfReviewed: 90,
      },
    },
  );
}

/** Fixture 6 Dec would include T4 — presence check helper */
export function fixture6DecemberWithT4(): FixtureResult {
  return runLeaves(
    [
      task("T4", 24, 1.5, 80, true, 25),
    ],
    {
      baseTarget: 120,
      availableDays: 24,
      workingDays: 24,
      submittedDays: 24,
      rating: 4,
      rework: {
        tasksReviewed: 1,
        empCausedCycles: 0,
        empCausedHours: 0,
        shareAdjEstOfReviewed: 24,
      },
    },
  );
}

/** Fixture 7 — multi-assignee → 83.28 A */
export function fixture7(): FixtureResult {
  return runLeaves(
    [
      task("X", 40, 2, 80, true, 26, 0.6, 24),
      task("T2", 30, 1, 100, true, 30),
      task("T3", 20, 1.5, 80, false, 22),
    ],
    {
      baseTarget: 120,
      availableDays: 24,
      workingDays: 24,
      submittedDays: 23,
      rating: 4,
      rework: {
        tasksReviewed: 3,
        empCausedCycles: 1,
        empCausedHours: 4,
        shareAdjEstOfReviewed: 74,
      },
    },
  );
}

/** Fixture 8 — dept weight override → 83.03 A */
export function fixture8Override(): FixtureResult {
  return runLeaves(
    [
      task("T1", 24, 1, 100, true, 22),
      task("T2", 30, 1.5, 80, true, 36),
      task("T3", 16, 1, 60, false, 16),
      task("T4", 12, 0.75, 80, true, 12),
    ],
    {
      baseTarget: 100,
      availableDays: 24,
      workingDays: 24,
      submittedDays: 22,
      rating: 4,
      rework: {
        tasksReviewed: 4,
        empCausedCycles: 1,
        empCausedHours: 3,
        shareAdjEstOfReviewed: 82,
      },
      weights: {
        target: 20,
        quality: 30,
        deadline: 20,
        compliance: 5,
        estimation: 5,
        rework: 15,
        communication: 5,
      },
    },
  );
}

/** Fixture 8 with default weights → 84.61 */
export function fixture8DefaultWeights(): FixtureResult {
  return runLeaves(
    [
      task("T1", 24, 1, 100, true, 22),
      task("T2", 30, 1.5, 80, true, 36),
      task("T3", 16, 1, 60, false, 16),
      task("T4", 12, 0.75, 80, true, 12),
    ],
    {
      baseTarget: 100,
      availableDays: 24,
      workingDays: 24,
      submittedDays: 22,
      rating: 4,
      rework: {
        tasksReviewed: 4,
        empCausedCycles: 1,
        empCausedHours: 3,
        shareAdjEstOfReviewed: 82,
      },
    },
  );
}
