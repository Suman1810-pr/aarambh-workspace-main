import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { ZodError } from "zod";
import { AppError } from "@/lib/errors";
import { setActionErrorFlash } from "@/lib/actions/flash";

function messageFromError(err: unknown): string {
  if (err instanceof AppError) return err.message;
  if (err instanceof ZodError) return "Check the form and try again.";
  if (err instanceof Error && err.message === "UNAUTHORIZED") {
    return "Sign in required.";
  }
  if (
    err &&
    typeof err === "object" &&
    "name" in err &&
    String((err as { name: unknown }).name).startsWith("PrismaClient")
  ) {
    console.error("[runFormAction] Prisma error:", err);
    const name = String((err as { name: unknown }).name);
    const code = "code" in err ? String((err as { code: unknown }).code) : "";
    if (code === "P2002") return "An item with that value already exists.";
    if (code === "P2003") return "Referenced record was not found or cannot be linked.";
    if (name === "PrismaClientValidationError") {
      return "Please check the entered values (numbers and dates) and try again.";
    }
    return "Database operation failed. Please check your input and try again.";
  }
  if (err instanceof Error && err.message) return err.message;
  return "Something went wrong. Please try again.";
}

function pathFromReferer(referer: string | null, fallbackPath: string): string {
  if (!referer) return fallbackPath;
  try {
    const u = new URL(referer);
    return `${u.pathname}${u.search}` || fallbackPath;
  } catch {
    return fallbackPath;
  }
}

/**
 * Runs a form server action body. On AppError/Zod/unknown failure, sets a flash
 * cookie and redirects back instead of throwing into Next’s global error UI.
 * Successful `redirect()` calls are rethrown unchanged.
 */
export async function runFormAction<T = void>(
  fallbackPath: string,
  fn: () => Promise<T>,
): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (isRedirectError(err)) throw err;
    const message = messageFromError(err);
    await setActionErrorFlash(message);
    const referer = (await headers()).get("referer");
    redirect(pathFromReferer(referer, fallbackPath));
  }
}
