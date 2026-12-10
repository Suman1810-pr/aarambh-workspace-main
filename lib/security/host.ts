/**
 * Host comparison for Origin / CSRF checks.
 * Treats localhost and 127.0.0.1 as equivalent (same machine, different names).
 */

export function normalizeLoopbackHost(host: string): string {
  const h = host.toLowerCase();
  const [name, port] = h.includes("]")
    ? (() => {
        const m = h.match(/^\[([^\]]+)\](?::(\d+))?$/);
        return m ? [m[1]!, m[2]] : [h, undefined];
      })()
    : h.split(":");
  const n = name === "127.0.0.1" || name === "::1" ? "localhost" : name;
  return port ? `${n}:${port}` : n!;
}

/** True if two host[:port] values refer to the same allowed origin host. */
export function hostsEquivalent(a: string, b: string): boolean {
  return normalizeLoopbackHost(a) === normalizeLoopbackHost(b);
}

/**
 * Allow Origin/Referer when it matches the request Host (same-origin)
 * or the configured APP_URL host (canonical app URL).
 */
export function isAllowedOriginHost(
  originOrRefererHost: string,
  requestHost: string,
  appUrlHost: string,
): boolean {
  return (
    hostsEquivalent(originOrRefererHost, requestHost) ||
    hostsEquivalent(originOrRefererHost, appUrlHost)
  );
}

export function hostFromUrl(url: string): string | null {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return null;
  }
}
