import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { applySecurityHeaders } from "@/lib/security/headers";
import { hostFromUrl, isAllowedOriginHost } from "@/lib/security/host";
import {
  ACTION_ERROR_COOKIE,
  ACTION_ERROR_HEADER,
  decodeFlashValue,
  encodeFlashValue,
  flashCookieOptions,
} from "@/lib/actions/flash-constants";

const PUBLIC = ["/login", "/api/auth/login", "/api/health", "/api/cron"];

/** Server-action Origin failures must not return JSON 403 (opaque Next error UI). */
function rejectServerActionOrigin(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.search = "";
  const res = NextResponse.redirect(url, 303);
  res.cookies.set(ACTION_ERROR_COOKIE, "Invalid origin", flashCookieOptions());
  return applySecurityHeaders(res);
}

function appHostFromEnv(req: NextRequest): string {
  const raw = process.env.APP_URL || `${req.nextUrl.protocol}//${req.nextUrl.host}`;
  try {
    return new URL(raw).host.toLowerCase();
  } catch {
    return req.nextUrl.host.toLowerCase();
  }
}

function requestHost(req: NextRequest): string {
  const xf = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (xf) return xf.toLowerCase();
  return (req.headers.get("host") || req.nextUrl.host).toLowerCase();
}

/** Same-origin or APP_URL host; localhost ≡ 127.0.0.1. */
export function originOk(req: NextRequest): boolean {
  const app = appHostFromEnv(req);
  const reqHost = requestHost(req);
  const origin = req.headers.get("origin");
  if (origin) {
    const h = hostFromUrl(origin);
    if (!h) return false;
    return isAllowedOriginHost(h, reqHost, app);
  }
  const referer = req.headers.get("referer");
  if (referer) {
    const h = hostFromUrl(referer);
    if (!h) return false;
    return isAllowedOriginHost(h, reqHost, app);
  }
  // Server actions from browsers always send Origin; allow missing outside production.
  return process.env.NODE_ENV !== "production";
}

function nextWithFlash(request: NextRequest): NextResponse {
  const flash = request.cookies.get(ACTION_ERROR_COOKIE)?.value;
  const requestHeaders = new Headers(request.headers);
  if (flash) {
    // Re-encode to ASCII so legacy/unencoded Unicode flash cookies never crash Headers.set().
    requestHeaders.set(ACTION_ERROR_HEADER, encodeFlashValue(decodeFlashValue(flash)));
  }
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  if (flash) {
    response.cookies.set(ACTION_ERROR_COOKIE, "", { ...flashCookieOptions(0), maxAge: 0 });
  }
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const method = request.method.toUpperCase();

  if (
    ["POST", "PUT", "PATCH", "DELETE"].includes(method) &&
    pathname.startsWith("/api/") &&
    pathname !== "/api/auth/login" &&
    pathname !== "/api/health" &&
    !pathname.startsWith("/api/cron/")
  ) {
    if (!originOk(request)) {
      const res = NextResponse.json(
        { code: "ORIGIN_FORBIDDEN", message: "Invalid origin", requestId: "proxy" },
        { status: 403 },
      );
      return applySecurityHeaders(res);
    }
  }

  // Next server actions are POST to page URLs — require Origin match
  if (
    ["POST", "PUT", "PATCH", "DELETE"].includes(method) &&
    !pathname.startsWith("/api/") &&
    !pathname.startsWith("/_next")
  ) {
    if (!originOk(request)) {
      const isServerAction = Boolean(
        request.headers.get("next-action") || request.headers.get("Next-Action"),
      );
      if (isServerAction) {
        return rejectServerActionOrigin(request);
      }
      const res = NextResponse.json(
        { code: "ORIGIN_FORBIDDEN", message: "Invalid origin", requestId: "proxy" },
        { status: 403 },
      );
      return applySecurityHeaders(res);
    }
  }

  let response: NextResponse;

  if (
    PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon")
  ) {
    response = method === "GET" ? nextWithFlash(request) : NextResponse.next();
  } else {
    const token = request.cookies.get("agpm_session")?.value;
    if (!token && !pathname.startsWith("/api/")) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("next", pathname);
      response = NextResponse.redirect(url);
    } else if (!token && pathname.startsWith("/api/")) {
      response = NextResponse.json(
        { code: "UNAUTHORIZED", message: "Sign in required", requestId: "proxy" },
        { status: 401 },
      );
    } else {
      response = method === "GET" ? nextWithFlash(request) : NextResponse.next();
    }
  }

  return applySecurityHeaders(response);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
