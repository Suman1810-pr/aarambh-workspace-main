import { describe, expect, it } from "vitest";
import { classifyEmployeeCaused } from "@/lib/quality/rework-reasons";
import { detectMimeFromBuffer, assertExtensionMatches } from "@/lib/files/magic";
import { AppError } from "@/lib/errors";

describe("rework cause classification", () => {
  it("marks first four as employee-caused", () => {
    expect(classifyEmployeeCaused("employee_mistake")).toBe(true);
    expect(classifyEmployeeCaused("requirement_not_followed")).toBe(true);
    expect(classifyEmployeeCaused("poor_quality")).toBe(true);
    expect(classifyEmployeeCaused("incomplete_work")).toBe(true);
  });
  it("never marks client/management as employee-caused", () => {
    expect(classifyEmployeeCaused("client_change")).toBe(false);
    expect(classifyEmployeeCaused("management_change")).toBe(false);
  });
  it("requires explicit flag for other", () => {
    expect(classifyEmployeeCaused("other", false)).toBe(false);
    expect(() => classifyEmployeeCaused("other")).toThrow();
  });
});

describe("file magic validation", () => {
  it("rejects non-image bytes named .png", () => {
    expect(() => detectMimeFromBuffer(Buffer.from("hello"))).toThrow(AppError);
  });
  it("detects PNG and rejects extension mismatch", () => {
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    const d = detectMimeFromBuffer(png);
    expect(d.mimeType).toBe("image/png");
    expect(() => assertExtensionMatches("note.txt", d)).toThrow(AppError);
  });
});
