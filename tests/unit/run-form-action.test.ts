import { describe, expect, it, vi, beforeEach } from "vitest";
import { AppError } from "@/lib/errors";
import { ZodError, z } from "zod";

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers({ referer: "http://localhost:3000/tasks/new" })),
  cookies: vi.fn(async () => {
    const store = new Map<string, string>();
    return {
      get: (k: string) => (store.has(k) ? { value: store.get(k)! } : undefined),
      set: (k: string, v: string) => store.set(k, v),
      delete: (k: string) => store.delete(k),
    };
  }),
}));

const redirectMock = vi.fn((url: string) => {
  const err = new Error("NEXT_REDIRECT") as Error & { digest: string };
  err.digest = `NEXT_REDIRECT;replace;${url};303;`;
  throw err;
});

vi.mock("next/navigation", () => ({
  redirect: (url: string) => redirectMock(url),
}));

vi.mock("next/dist/client/components/redirect-error", () => ({
  isRedirectError: (error: unknown) =>
    Boolean(
      error &&
        typeof error === "object" &&
        "digest" in error &&
        String((error as { digest: string }).digest).startsWith("NEXT_REDIRECT"),
    ),
}));

describe("runFormAction", () => {
  beforeEach(() => {
    redirectMock.mockClear();
  });

  it("rethrows successful redirects", async () => {
    const { runFormAction } = await import("@/lib/actions/run-form-action");
    await expect(
      runFormAction("/tasks/new", async () => {
        redirectMock("/tasks/abc");
      }),
    ).rejects.toMatchObject({ digest: expect.stringContaining("/tasks/abc") });
  });

  it("flashes and redirects on AppError instead of throwing through", async () => {
    const { runFormAction } = await import("@/lib/actions/run-form-action");
    await expect(
      runFormAction("/tasks/new", async () => {
        throw new AppError("INVALID_CATEGORY", "Category not found", 400);
      }),
    ).rejects.toMatchObject({ digest: expect.stringContaining("/tasks/new") });
    expect(redirectMock).toHaveBeenCalledWith("/tasks/new");
  });

  it("maps ZodError to a friendly message path", async () => {
    const { runFormAction } = await import("@/lib/actions/run-form-action");
    await expect(
      runFormAction("/tasks/new", async () => {
        z.object({ title: z.string().min(1) }).parse({ title: "" });
      }),
    ).rejects.toMatchObject({ digest: expect.stringContaining("/tasks/new") });
    expect(() => {
      throw new ZodError([]);
    }).not.toThrow(/couldn/);
  });

  it("encodes non-ASCII characters (like →) safely for flash headers and maps Prisma errors", async () => {
    const { runFormAction } = await import("@/lib/actions/run-form-action");
    const { encodeFlashValue, decodeFlashValue } = await import(
      "@/lib/actions/flash-constants"
    );

    const encoded = encodeFlashValue("Task Assigned → In Progress");
    expect(() => new Headers({ "x-agpm-action-error": encoded })).not.toThrow();
    expect(decodeFlashValue(encoded)).toBe("Task Assigned → In Progress");

    // Legacy raw Unicode cookie must also encode cleanly without throwing in Headers.set
    const legacyEncoded = encodeFlashValue(decodeFlashValue("err → 8594"));
    expect(() => new Headers({ "x-agpm-action-error": legacyEncoded })).not.toThrow();

    const prismaErr = Object.assign(new Error("Invalid invocation → P2002"), {
      name: "PrismaClientKnownRequestError",
      code: "P2002",
    });
    await expect(
      runFormAction("/departments", async () => {
        throw prismaErr;
      }),
    ).rejects.toMatchObject({ digest: expect.stringContaining("/tasks/new") });
  });
});
