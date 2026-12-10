import { describe, expect, it } from "vitest";
import { validateEnv } from "@/lib/env";

const base = {
  NODE_ENV: "development",
  APP_URL: "http://localhost:3000",
  DATABASE_PROVIDER: "sqlite",
  DATABASE_URL: "file:./prisma/dev.db",
  AUTH_SECRET: "dev-only-change-me-to-32-chars-min",
  UPLOAD_DIR: "./.data/uploads",
};

describe("validateEnv", () => {
  it("accepts local development sqlite", () => {
    const env = validateEnv(base);
    expect(env.DATABASE_PROVIDER).toBe("sqlite");
  });

  it("allows local production sqlite over localhost", () => {
    const env = validateEnv({
      ...base,
      NODE_ENV: "production",
      APP_URL: "http://127.0.0.1:3000",
    });
    expect(env.DATABASE_PROVIDER).toBe("sqlite");
  });

  it("rejects sqlite on a real production host", () => {
    expect(() =>
      validateEnv({
        ...base,
        NODE_ENV: "production",
        APP_URL: "https://app.example.com",
        DATABASE_PROVIDER: "sqlite",
        UPLOAD_DIR: "/var/uploads",
      }),
    ).toThrow(/sqlite is not allowed/);
  });

  it("requires https and absolute upload dir on production host", () => {
    expect(() =>
      validateEnv({
        ...base,
        NODE_ENV: "production",
        APP_URL: "http://app.example.com",
        DATABASE_PROVIDER: "mysql",
        UPLOAD_DIR: "/var/uploads",
      }),
    ).toThrow(/https/);

    expect(() =>
      validateEnv({
        ...base,
        NODE_ENV: "production",
        APP_URL: "https://app.example.com",
        DATABASE_PROVIDER: "mysql",
        UPLOAD_DIR: "relative/uploads",
      }),
    ).toThrow(/absolute path/);
  });

  it("skips production host rules during next build", () => {
    const env = validateEnv(
      {
        ...base,
        NODE_ENV: "production",
        APP_URL: "https://app.example.com",
        DATABASE_PROVIDER: "sqlite",
        UPLOAD_DIR: "./.data/uploads",
      },
      { nextPhase: "phase-production-build" },
    );
    expect(env.DATABASE_PROVIDER).toBe("sqlite");
  });

  it("allows missing runtime env vars during next build", () => {
    const env = validateEnv(
      { NODE_ENV: "production" },
      { nextPhase: "phase-production-build" },
    );
    expect(env.DATABASE_PROVIDER).toBe("mysql");
    expect(env.APP_URL).toMatch(/^https:\/\//);
  });

  it("derives APP_URL, DATABASE_PROVIDER, and UPLOAD_DIR defaults on Vercel", () => {
    const env = validateEnv({
      NODE_ENV: "production",
      VERCEL: "1",
      VERCEL_URL: "my-app-preview.vercel.app",
      DATABASE_URL: "mysql://user:pass@db.example.com:3306/agpm",
      AUTH_SECRET: "prod-secret-at-least-32-characters-long",
    });
    expect(env.APP_URL).toBe("https://my-app-preview.vercel.app");
    expect(env.DATABASE_PROVIDER).toBe("mysql");
    expect(env.UPLOAD_DIR).toBe("/tmp/uploads");
  });
});
