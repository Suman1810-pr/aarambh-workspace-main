import { describe, expect, it } from "vitest";
import {
  canTransitionProject,
  canTransitionTask,
  isDeferredTaskTransition,
} from "@/lib/work/transitions";
import { sharesTotalOne } from "@/lib/work/shares";
import { wouldCreateCycle } from "@/lib/work/dependencies";
import { nextSeqCode } from "@/lib/id";
import { parseReportDateParam } from "@/services/reports/catalog";

describe("project transitions", () => {
  it("allows planning to active", () => {
    expect(canTransitionProject("planning", "active")).toBe(true);
  });
  it("blocks completed to active", () => {
    expect(canTransitionProject("completed", "active")).toBe(false);
  });
});

describe("task transitions", () => {
  it("allows assigned to in_progress", () => {
    expect(canTransitionTask("assigned", "in_progress")).toBe(true);
  });
  it("no longer defers review transitions (Phase 5)", () => {
    expect(isDeferredTaskTransition("submitted_for_review")).toBe(false);
    expect(isDeferredTaskTransition("approved")).toBe(false);
    expect(isDeferredTaskTransition("in_progress")).toBe(false);
  });
});

describe("sharesTotalOne", () => {
  it("accepts summing to 1", () => {
    expect(sharesTotalOne([0.5, 0.5])).toBe(true);
    expect(sharesTotalOne([1])).toBe(true);
  });
  it("rejects bad totals", () => {
    expect(sharesTotalOne([0.4, 0.4])).toBe(false);
  });
});

describe("wouldCreateCycle", () => {
  it("detects direct and indirect cycles", () => {
    const map = new Map<string, string[]>([
      ["a", ["b"]],
      ["b", ["c"]],
    ]);
    expect(wouldCreateCycle(map, "c", "a")).toBe(true);
    expect(wouldCreateCycle(map, "a", "c")).toBe(false);
    expect(wouldCreateCycle(map, "x", "x")).toBe(true);
  });
});

describe("nextSeqCode and parseReportDateParam", () => {
  it("generates collision-free sequential codes across deleted gaps", () => {
    expect(nextSeqCode("AG", [])).toBe("AG-001");
    expect(nextSeqCode("AG", ["AG-022"])).toBe("AG-023");
    expect(nextSeqCode("PRJ", ["PRJ-001", "PRJ-004"])).toBe("PRJ-005");
  });

  it("falls back safely when report date query params are invalid", () => {
    const fb = new Date("2026-12-01T00:00:00.000Z");
    expect(parseReportDateParam("invalid-date", fb)).toBe(fb);
    expect(parseReportDateParam(undefined, fb)).toBe(fb);
    expect(parseReportDateParam("2026-12-02", fb).toISOString().slice(0, 10)).toBe("2026-12-02");
  });
});
