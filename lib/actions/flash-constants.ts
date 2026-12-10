export const ACTION_ERROR_COOKIE = "agpm_action_error";

/** Forwarded by middleware onto the request when consuming the flash cookie. */
export const ACTION_ERROR_HEADER = "x-agpm-action-error";

export function flashCookieOptions(maxAge = 60) {
  return {
    httpOnly: true as const,
    path: "/",
    maxAge,
    sameSite: "lax" as const,
  };
}

/** Encode flash text to ASCII so HTTP headers never fail on Unicode (>255). */
export function encodeFlashValue(raw: string): string {
  return encodeURIComponent(raw);
}

export function decodeFlashValue(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
