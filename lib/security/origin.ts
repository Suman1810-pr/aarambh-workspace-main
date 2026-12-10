import { env } from "@/lib/env";
import { hostFromUrl, isAllowedOriginHost } from "@/lib/security/host";

function appHost(): string {
  try {
    return new URL(env.APP_URL).host.toLowerCase();
  } catch {
    return "127.0.0.1:3000";
  }
}

/** True when Origin or Referer matches request Host or APP_URL (mutating requests). */
export function originAllowed(request: Request): boolean {
  const app = appHost();
  const requestHost =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim().toLowerCase() ||
    request.headers.get("host")?.toLowerCase() ||
    app;

  const origin = request.headers.get("origin");
  if (origin) {
    const h = hostFromUrl(origin);
    if (!h) return false;
    return isAllowedOriginHost(h, requestHost, app);
  }
  const referer = request.headers.get("referer");
  if (referer) {
    const h = hostFromUrl(referer);
    if (!h) return false;
    return isAllowedOriginHost(h, requestHost, app);
  }
  // Allow missing Origin only outside production (curl / scripts).
  if (env.NODE_ENV !== "production") return true;
  return false;
}

export function assertMutatingOrigin(request: Request): void {
  if (!originAllowed(request)) {
    const err = new Error("Origin check failed");
    (err as Error & { status: number; code: string }).status = 403;
    (err as Error & { status: number; code: string }).code = "ORIGIN_FORBIDDEN";
    throw err;
  }
}
