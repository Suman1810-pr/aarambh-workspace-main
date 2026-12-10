import { describe, expect, it } from "vitest";
import {
  elapsedHours,
  rangesOverlap,
  splitSegmentAtMidnight,
  weekStartMonday,
} from "@/lib/time/segments";
import { canTransitionTimer } from "@/lib/time/transitions";

describe("timer transitions", () => {
  it("allows running to paused and stopped", () => {
    expect(canTransitionTimer("running", "paused")).toBe(true);
    expect(canTransitionTimer("running", "stopped")).toBe(true);
    expect(canTransitionTimer("stopped", "running")).toBe(false);
  });
});

describe("elapsedHours", () => {
  it("sums closed segments", () => {
    const a = new Date("2026-12-01T04:00:00.000Z");
    const b = new Date("2026-12-01T05:30:00.000Z");
    expect(elapsedHours([{ startedAt: a, endedAt: b }])).toBe(1.5);
  });
});

describe("weekStartMonday", () => {
  it("returns Monday for a Wednesday in IST", () => {
    // Wed 2026-12-02 10:00 IST = 2026-12-02 04:30 UTC
    const wed = new Date("2026-12-02T04:30:00.000Z");
    const monday = weekStartMonday(wed);
    const ymd = monday.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    expect(ymd).toBe("2026-11-30");
  });
});

describe("splitSegmentAtMidnight", () => {
  it("splits across IST midnight", () => {
    // 23:30 IST Dec 1 → 00:30 IST Dec 2
    const start = new Date("2026-12-01T18:00:00.000Z"); // 23:30 IST
    const end = new Date("2026-12-01T19:00:00.000Z"); // 00:30 IST next day
    const pieces = splitSegmentAtMidnight(start, end);
    expect(pieces.length).toBe(2);
    expect(pieces[0]!.endedAt.getTime() - pieces[0]!.startedAt.getTime()).toBe(30 * 60 * 1000);
    expect(pieces[1]!.endedAt.getTime() - pieces[1]!.startedAt.getTime()).toBe(30 * 60 * 1000);
  });
});

describe("rangesOverlap", () => {
  it("detects overlap", () => {
    const a0 = new Date("2026-12-01T10:00:00Z");
    const a1 = new Date("2026-12-01T11:00:00Z");
    const b0 = new Date("2026-12-01T10:30:00Z");
    const b1 = new Date("2026-12-01T11:30:00Z");
    expect(rangesOverlap(a0, a1, b0, b1)).toBe(true);
    expect(rangesOverlap(a0, a1, a1, b1)).toBe(false);
  });
});
