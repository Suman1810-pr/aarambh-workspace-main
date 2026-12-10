import { describe, expect, it } from "vitest";
import {
  hostsEquivalent,
  isAllowedOriginHost,
  normalizeLoopbackHost,
} from "@/lib/security/host";

describe("origin host matching", () => {
  it("treats localhost and 127.0.0.1 as equivalent", () => {
    expect(hostsEquivalent("localhost:3000", "127.0.0.1:3000")).toBe(true);
    expect(normalizeLoopbackHost("127.0.0.1:3000")).toBe("localhost:3000");
  });

  it("allows Origin matching request Host even if APP_URL differs by loopback name", () => {
    expect(
      isAllowedOriginHost("localhost:3000", "localhost:3000", "127.0.0.1:3000"),
    ).toBe(true);
    expect(
      isAllowedOriginHost("127.0.0.1:3000", "localhost:3000", "127.0.0.1:3000"),
    ).toBe(true);
  });

  it("allows Origin matching APP_URL when Host uses the other loopback name", () => {
    expect(
      isAllowedOriginHost("127.0.0.1:3000", "127.0.0.1:3000", "127.0.0.1:3000"),
    ).toBe(true);
  });

  it("rejects cross-site Origins", () => {
    expect(
      isAllowedOriginHost("evil.example", "localhost:3000", "127.0.0.1:3000"),
    ).toBe(false);
    expect(
      isAllowedOriginHost("localhost:3001", "localhost:3000", "127.0.0.1:3000"),
    ).toBe(false);
  });
});
