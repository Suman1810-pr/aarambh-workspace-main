import { describe, expect, it } from "vitest";
import { canTransitionTimesheet, isDeferredTaskTransition } from "@/lib/work/transitions";

describe("timesheet transitions", () => {
  it("allows draft to submitted", () => {
    expect(canTransitionTimesheet("draft", "submitted")).toBe(true);
  });
  it("allows submitted to approved/rejected/correction", () => {
    expect(canTransitionTimesheet("submitted", "approved")).toBe(true);
    expect(canTransitionTimesheet("submitted", "rejected")).toBe(true);
    expect(canTransitionTimesheet("submitted", "correction_requested")).toBe(true);
  });
  it("blocks approved to draft", () => {
    expect(canTransitionTimesheet("approved", "draft")).toBe(false);
  });
  it("allows approved to correction_requested", () => {
    expect(canTransitionTimesheet("approved", "correction_requested")).toBe(true);
  });
});

describe("deferred task transitions after Phase 4", () => {
  it("no longer defers submit-for-review", () => {
    expect(isDeferredTaskTransition("submitted_for_review")).toBe(false);
  });
  it("no longer defers approve/rework after Phase 5", () => {
    expect(isDeferredTaskTransition("approved")).toBe(false);
    expect(isDeferredTaskTransition("rework_required")).toBe(false);
  });
});
