import { describe, expect, it } from "vitest";
import {
  fixture1A,
  fixture1B,
  fixture2,
  fixture2WithoutProrate,
  fixture3,
  fixture4,
  fixture5Correct,
  fixture5WrongAttribution,
  fixture6November,
  fixture6DecemberWithT4,
  fixture7,
  fixture8Override,
  fixture8DefaultWeights,
} from "@/lib/kpi/fixtures";

describe("KPI-SPEC §9 golden fixtures", () => {
  it("1A no tasks target set → 30.00 D provisional", () => {
    const r = fixture1A();
    expect(r.finalScore).toBe("30.00");
    expect(r.grade).toBe("D");
    expect(r.coveragePct).toBe("37.50");
    expect(r.needsManualReview).toBe(true);
  });

  it("1B no tasks no target → 90.00 A+ provisional", () => {
    const r = fixture1B();
    expect(r.finalScore).toBe("90.00");
    expect(r.grade).toBe("A+");
    expect(r.coveragePct).toBe("12.50");
    expect(r.needsManualReview).toBe(true);
  });

  it("2 leave-heavy → 88.37 A; without pro-rate would be ~77.54 B", () => {
    const r = fixture2();
    expect(r.finalScore).toBe("88.37");
    expect(r.grade).toBe("A");
    const bad = fixture2WithoutProrate();
    expect(bad.finalScore).toBe("77.54");
    expect(bad.grade).toBe("B");
  });

  it("3 mid-month joiner → 77.63 B coverage 95%", () => {
    const r = fixture3();
    expect(r.finalScore).toBe("77.63");
    expect(r.grade).toBe("B");
    expect(r.coveragePct).toBe("95.00");
  });

  it("4 long hours low quality → 58.04 D", () => {
    const r = fixture4();
    expect(r.finalScore).toBe("58.04");
    expect(r.grade).toBe("D");
  });

  it("5 client rework excluded → 96.97 A+; wrong attribution differs", () => {
    const ok = fixture5Correct();
    expect(ok.finalScore).toBe("96.97");
    expect(ok.grade).toBe("A+");
    const wrong = fixture5WrongAttribution();
    expect(wrong.finalScore).toBe("87.31");
    expect(ok.finalScore).not.toBe(wrong.finalScore);
  });

  it("6 approval credit month — T4 absent Nov present Dec", () => {
    const nov = fixture6November();
    expect(nov.finalScore).toBe("92.28");
    expect(nov.grade).toBe("A+");
    const dec = fixture6DecemberWithT4();
    expect(Number(dec.finalScore)).toBeGreaterThan(0);
    expect(nov.finalScore).not.toBe(dec.finalScore);
  });

  it("7 multi-assignee → 83.28 A", () => {
    const r = fixture7();
    expect(r.finalScore).toBe("83.28");
    expect(r.grade).toBe("A");
  });

  it("8 dept override → 83.03 A not default 84.61", () => {
    const ov = fixture8Override();
    expect(ov.finalScore).toBe("83.03");
    expect(ov.grade).toBe("A");
    const def = fixture8DefaultWeights();
    expect(def.finalScore).toBe("84.61");
    expect(ov.finalScore).not.toBe(def.finalScore);
  });
});
