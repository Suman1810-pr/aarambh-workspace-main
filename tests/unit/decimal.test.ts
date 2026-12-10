import { describe, expect, it } from "vitest";
import { round2, round2Number } from "@/lib/decimal";

describe("round2", () => {
  it("rounds half up", () => {
    expect(round2(1.225)).toBe("1.23");
    expect(round2(1.224)).toBe("1.22");
    expect(round2("8")).toBe("8.00");
  });

  it("returns a number helper", () => {
    expect(round2Number(2.5)).toBe(2.5);
  });
});
