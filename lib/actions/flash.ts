import { cookies, headers } from "next/headers";
import {
  ACTION_ERROR_COOKIE,
  ACTION_ERROR_HEADER,
  decodeFlashValue,
  encodeFlashValue,
  flashCookieOptions,
} from "@/lib/actions/flash-constants";

export {
  ACTION_ERROR_COOKIE,
  ACTION_ERROR_HEADER,
  decodeFlashValue,
  encodeFlashValue,
  flashCookieOptions,
} from "@/lib/actions/flash-constants";

const MAX_LEN = 300;

/** Store a short-lived error for the next page render. */
export async function setActionErrorFlash(message: string) {
  const jar = await cookies();
  jar.set(
    ACTION_ERROR_COOKIE,
    encodeFlashValue(message.slice(0, MAX_LEN)),
    flashCookieOptions(),
  );
}

/**
 * Read the action error flash. Prefer the middleware-forwarded header
 * (cookie is cleared on the response). Do not mutate cookies during RSC render.
 */
export async function readActionErrorFlash(): Promise<string | null> {
  const h = await headers();
  const fromHeader = h.get(ACTION_ERROR_HEADER);
  if (fromHeader) return decodeFlashValue(fromHeader);
  const jar = await cookies();
  const fromCookie = jar.get(ACTION_ERROR_COOKIE)?.value;
  return fromCookie ? decodeFlashValue(fromCookie) : null;
}
