import { clamp01, normaliseHigher, normaliseLower, gradeFromScore } from "@/lib/kpi/math";
import { round2, round2Number, round4 } from "@/lib/decimal";

export type MetricState = "scored" | "not_applicable" | "insufficient";

export type LeafResult = {
  key: string;
  state: MetricState;
  raw: number | null;
  normalised: number | null;
  weight: number;
  contribution: number | null;
  formulaText: string;
  sources?: unknown;
};

export type CreditedTaskInput = {
  taskId: string;
  originalEstHours: number;
  complexityMultiplier: number;
  share: number;
  qualityScore: number | null; // 0-100 final cycle
  onTime: boolean;
  countedActualHours: number;
  effectiveEstimate: number;
};

export type ReworkInput = {
  tasksReviewed: number;
  empCausedCycles: number;
  empCausedHours: number;
  shareAdjEstOfReviewed: number;
};

/** Share-adjusted estimate = originalEst × share */
export function shareAdjEst(t: CreditedTaskInput): number {
  return t.originalEstHours * t.share;
}

/** Weighted output = est × complexity × share */
export function weightedOutput(t: CreditedTaskInput): number {
  return t.originalEstHours * t.complexityMultiplier * t.share;
}

export function proRatedTarget(
  baseTarget: number,
  availableDays: number,
  workingDaysInMonth: number,
): number {
  if (workingDaysInMonth <= 0) return 0;
  return Number(round4((baseTarget * availableDays) / workingDaysInMonth));
}

export function calcTargetAchievement(input: {
  tasks: CreditedTaskInput[];
  proRatedTarget: number;
  weight: number;
}): LeafResult {
  const formula =
    "raw = Σ(est×cx×share) / proRatedTarget; normalised = clamp(raw,0,1)×100";
  if (input.proRatedTarget <= 0) {
    return {
      key: "task_target",
      state: "not_applicable",
      raw: null,
      normalised: null,
      weight: input.weight,
      contribution: null,
      formulaText: formula,
    };
  }
  const out = input.tasks.reduce((s, t) => s + weightedOutput(t), 0);
  const raw = out / input.proRatedTarget;
  const normalised = clamp01(raw) * 100;
  return {
    key: "task_target",
    state: "scored",
    raw: Number(round4(raw)),
    normalised: round2Number(normalised),
    weight: input.weight,
    contribution: null,
    formulaText: formula,
    sources: { taskIds: input.tasks.map((t) => t.taskId), weightedOutput: out },
  };
}

export function calcWorkQuality(input: {
  tasks: CreditedTaskInput[];
  weight: number;
  minSample?: number;
}): LeafResult {
  const min = input.minSample ?? 3;
  const formula = "raw = Σ(cycleScore×shareAdjEst)/Σ(shareAdjEst); cycleScore=avgStars×20";
  const usable = input.tasks.filter((t) => t.qualityScore != null);
  if (usable.length < min) {
    return {
      key: "work_quality",
      state: "insufficient",
      raw: null,
      normalised: null,
      weight: input.weight,
      contribution: null,
      formulaText: formula,
    };
  }
  let num = 0;
  let den = 0;
  for (const t of usable) {
    const sae = shareAdjEst(t);
    num += (t.qualityScore as number) * sae;
    den += sae;
  }
  const raw = den > 0 ? num / den : 0;
  return {
    key: "work_quality",
    state: "scored",
    raw: Number(round4(raw)),
    normalised: round2Number(raw),
    weight: input.weight,
    contribution: null,
    formulaText: formula,
    sources: { taskIds: usable.map((t) => t.taskId) },
  };
}

export function calcDeadlineAdherence(input: {
  tasks: CreditedTaskInput[];
  weight: number;
  minSample?: number;
}): LeafResult {
  const min = input.minSample ?? 3;
  const formula = "raw = Σ(shareAdjEst on-time)/Σ(shareAdjEst); normalised = raw×100";
  if (input.tasks.length < min) {
    return {
      key: "deadline",
      state: "insufficient",
      raw: null,
      normalised: null,
      weight: input.weight,
      contribution: null,
      formulaText: formula,
    };
  }
  let num = 0;
  let den = 0;
  for (const t of input.tasks) {
    const sae = shareAdjEst(t);
    den += sae;
    if (t.onTime) num += sae;
  }
  const raw = den > 0 ? num / den : 0;
  return {
    key: "deadline",
    state: "scored",
    raw: Number(round4(raw)),
    normalised: round2Number(raw * 100),
    weight: input.weight,
    contribution: null,
    formulaText: formula,
    sources: { taskIds: input.tasks.map((t) => t.taskId) },
  };
}

export function calcTimesheetCompliance(input: {
  availableDays: number;
  submittedDays: number;
  weight: number;
}): LeafResult {
  const formula = "raw = submittedDays / availableDays; normalised = raw×100";
  if (input.availableDays <= 0) {
    return {
      key: "timesheet_compliance",
      state: "not_applicable",
      raw: null,
      normalised: null,
      weight: input.weight,
      contribution: null,
      formulaText: formula,
    };
  }
  const raw = input.submittedDays / input.availableDays;
  return {
    key: "timesheet_compliance",
    state: "scored",
    raw: Number(round4(raw)),
    normalised: round2Number(raw * 100),
    weight: input.weight,
    contribution: null,
    formulaText: formula,
  };
}

export function calcEstimationAccuracy(input: {
  tasks: CreditedTaskInput[];
  weight: number;
  minSample?: number;
}): LeafResult {
  const min = input.minSample ?? 3;
  const formula =
    "taskAcc = 1−min(|act−effEst|/effEst,1); raw = Σ(taskAcc×shareAdjEst)/Σ(shareAdjEst)";
  if (input.tasks.length < min) {
    return {
      key: "estimation_accuracy",
      state: "insufficient",
      raw: null,
      normalised: null,
      weight: input.weight,
      contribution: null,
      formulaText: formula,
    };
  }
  let num = 0;
  let den = 0;
  for (const t of input.tasks) {
    const sae = shareAdjEst(t);
    const eff = t.effectiveEstimate > 0 ? t.effectiveEstimate : sae;
    const acc = 1 - Math.min(Math.abs(t.countedActualHours - eff) / eff, 1);
    num += acc * sae;
    den += sae;
  }
  const raw = den > 0 ? num / den : 0;
  return {
    key: "estimation_accuracy",
    state: "scored",
    raw: Number(round4(raw)),
    normalised: round2Number(raw * 100),
    weight: input.weight,
    contribution: null,
    formulaText: formula,
    sources: { taskIds: input.tasks.map((t) => t.taskId) },
  };
}

export function calcEmployeeRework(input: {
  rework: ReworkInput;
  weight: number;
  minReviewed?: number;
  reworkMax?: number;
}): LeafResult {
  const min = input.minReviewed ?? 3;
  const max = input.reworkMax ?? 0.5;
  const formula =
    "raw = 0.5×cycleRate + 0.5×hourRate; normalised = (1−clamp(raw/0.50,0,1))×100";
  if (input.rework.tasksReviewed < min) {
    return {
      key: "rework",
      state: "insufficient",
      raw: null,
      normalised: null,
      weight: input.weight,
      contribution: null,
      formulaText: formula,
    };
  }
  const cycleRate =
    input.rework.tasksReviewed > 0
      ? input.rework.empCausedCycles / input.rework.tasksReviewed
      : 0;
  const hourRate =
    input.rework.shareAdjEstOfReviewed > 0
      ? input.rework.empCausedHours / input.rework.shareAdjEstOfReviewed
      : 0;
  const raw = 0.5 * cycleRate + 0.5 * hourRate;
  const normalised = normaliseLower(raw, 0, max);
  return {
    key: "rework",
    state: "scored",
    raw: Number(round4(raw)),
    normalised: round2Number(normalised),
    weight: input.weight,
    contribution: null,
    formulaText: formula,
  };
}

export function calcManagerRating(input: {
  rating: number | null;
  weight: number;
}): LeafResult {
  const formula = "normalised = (rating − 1) / 4 × 100";
  if (input.rating == null) {
    return {
      key: "communication",
      state: "not_applicable",
      raw: null,
      normalised: null,
      weight: input.weight,
      contribution: null,
      formulaText: formula,
    };
  }
  const normalised = ((input.rating - 1) / 4) * 100;
  return {
    key: "communication",
    state: "scored",
    raw: input.rating,
    normalised: round2Number(normalised),
    weight: input.weight,
    contribution: null,
    formulaText: formula,
  };
}

export function finalizeLeaves(
  leaves: LeafResult[],
  coverageThreshold = 70,
): {
  leaves: LeafResult[];
  finalScore: string;
  coveragePct: string;
  grade: string;
  needsManualReview: boolean;
} {
  const scored = leaves.filter((l) => l.state === "scored" && l.normalised != null);
  const coverage = scored.reduce((a, l) => a + l.weight, 0);
  const totalWeight = leaves.reduce((a, l) => a + l.weight, 0);
  const final =
    coverage > 0
      ? scored.reduce((a, l) => a + l.weight * (l.normalised as number), 0) / coverage
      : 0;
  const withContrib = leaves.map((l) => {
    if (l.state !== "scored" || l.normalised == null || coverage <= 0) {
      return { ...l, contribution: null };
    }
    return {
      ...l,
      contribution: round2Number((l.weight * l.normalised) / coverage),
    };
  });
  const coveragePct = totalWeight > 0 ? (coverage / totalWeight) * 100 : 0;
  return {
    leaves: withContrib,
    finalScore: round2(final),
    coveragePct: round2(coveragePct),
    grade: gradeFromScore(final),
    needsManualReview: round2Number(coveragePct) < coverageThreshold,
  };
}

// re-export helpers used by fixtures
export { normaliseHigher, normaliseLower };
