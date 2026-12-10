import { describe, expect, it } from "vitest";
import { computeProjectHealth } from "@/lib/work/project-health";

describe("computeProjectHealth", () => {
  const now = new Date("2026-06-15T12:00:00Z");

  it("is on_track with no tasks", () => {
    expect(computeProjectHealth([], now).health).toBe("on_track");
  });

  it("flags a single overdue among many as at_risk", () => {
    const openOk = Array.from({ length: 6 }, () => ({
      status: "assigned",
      currentDeadline: new Date("2026-07-01T00:00:00Z"),
    }));
    const r = computeProjectHealth(
      [
        {
          status: "in_progress",
          currentDeadline: new Date("2026-06-01T00:00:00Z"),
        },
        ...openOk,
      ],
      now,
    );
    expect(r.overdue).toBe(1);
    expect(r.health).toBe("at_risk");
  });

  it("flags many overdue as off_track", () => {
    const r = computeProjectHealth(
      [
        { status: "in_progress", currentDeadline: new Date("2026-01-01") },
        { status: "assigned", currentDeadline: new Date("2026-02-01") },
        { status: "assigned", currentDeadline: new Date("2026-03-01") },
      ],
      now,
    );
    expect(r.health).toBe("off_track");
  });
});
