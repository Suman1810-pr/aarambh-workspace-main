export function parseMariaSsl(
  url: URL,
): boolean | { rejectUnauthorized: boolean } | undefined {
  const sslParam = url.searchParams.get("ssl");
  const sslAccept = url.searchParams.get("sslaccept");
  const sslMode = (
    url.searchParams.get("ssl-mode") ?? url.searchParams.get("sslmode")
  )?.toUpperCase();

  if (sslParam) {
    const lowered = sslParam.toLowerCase();
    if (lowered === "false" || lowered === "0") return undefined;
    if (lowered === "true" || lowered === "1") return { rejectUnauthorized: true };
    if (lowered.startsWith("{")) {
      try {
        return JSON.parse(sslParam) as { rejectUnauthorized: boolean };
      } catch {
        return { rejectUnauthorized: true };
      }
    }
  }

  if (sslAccept === "accept_invalid_certs" || sslMode === "PREFERRED") {
    return { rejectUnauthorized: false };
  }
  if (
    sslAccept === "strict" ||
    sslMode === "REQUIRED" ||
    sslMode === "VERIFY_CA" ||
    sslMode === "VERIFY_IDENTITY" ||
    sslMode === "REQUIRE" ||
    sslMode === "VERIFY-CA" ||
    sslMode === "VERIFY-FULL"
  ) {
    return { rejectUnauthorized: true };
  }
  if (sslMode === "DISABLED" || sslMode === "DISABLE") {
    return undefined;
  }
  if (url.hostname.endsWith(".tidbcloud.com")) {
    return { rejectUnauthorized: true };
  }
  return undefined;
}

export function mariaPoolConfig(databaseUrl: string) {
  const url = new URL(databaseUrl);
  const envLimit = Number(process.env.DB_CONNECTION_LIMIT);
  const isVercel = process.env.VERCEL === "1" || process.env.VERCEL === "true";
  const connectionLimit =
    Number.isFinite(envLimit) && envLimit > 0 ? envLimit : isVercel ? 2 : 5;
  const ssl = parseMariaSsl(url);

  return {
    host: url.hostname || "127.0.0.1",
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, "") || undefined,
    /** Keep pool small on serverless (Vercel) and leave room for worker/scripts. */
    connectionLimit,
    /** Fail fast instead of hanging ~10s then 500ing on a dead pool. */
    acquireTimeout: 8_000,
    connectTimeout: 5_000,
    /** Seconds; recycle idle connections before the server drops them. */
    idleTimeout: 60,
    allowPublicKeyRetrieval: true,
    ...(ssl !== undefined ? { ssl } : {}),
  };
}
