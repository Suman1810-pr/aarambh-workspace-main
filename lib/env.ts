import { z } from "zod";

const baseSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url(),
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_PROVIDER: z.enum(["sqlite", "mysql"]),
  DATABASE_URL: z.string().min(1),
  AUTH_SECRET: z.string().min(32),
  APP_TIMEZONE: z.string().min(1).default("Asia/Kolkata"),
  UPLOAD_DIR: z.string().min(1),
  MAX_UPLOAD_MB: z.coerce.number().positive().default(20),
  BACKUP_DIR: z.string().optional(),
  BACKUP_RETENTION_DAYS: z.coerce.number().int().positive().optional(),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});

export type Env = z.infer<typeof baseSchema>;

/** Normalize raw env with Vercel and Next-build fallbacks before Zod validation. */
function normalizeRawEnv(
  raw: Record<string, string | undefined>,
  isNextBuild: boolean,
): Record<string, string | undefined> {
  const normalized: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(raw)) {
    const trimmed = typeof value === "string" ? value.trim() : value;
    normalized[key] = trimmed === "" ? undefined : trimmed;
  }

  const isVercel = normalized.VERCEL === "1" || normalized.VERCEL === "true";

  if (normalized.APP_URL && !/^https?:\/\//i.test(normalized.APP_URL)) {
    normalized.APP_URL = `https://${normalized.APP_URL}`;
  }

  if (isVercel) {
    if (!normalized.APP_URL) {
      const vercelHost =
        normalized.VERCEL_PROJECT_PRODUCTION_URL || normalized.VERCEL_URL;
      if (vercelHost) {
        normalized.APP_URL = vercelHost.startsWith("http")
          ? vercelHost
          : `https://${vercelHost}`;
      }
    }
    if (!normalized.DATABASE_PROVIDER) {
      normalized.DATABASE_PROVIDER = "mysql";
    }
    if (!normalized.UPLOAD_DIR) {
      normalized.UPLOAD_DIR = "/tmp/uploads";
    }
  }

  if (isNextBuild) {
    normalized.APP_URL ||= "https://build.invalid";
    normalized.DATABASE_PROVIDER ||= "mysql";
    normalized.DATABASE_URL ||= "mysql://build:build@127.0.0.1:3306/build";
    normalized.AUTH_SECRET ||= "build-only-placeholder-secret-32chars!";
    normalized.UPLOAD_DIR ||= "/tmp/uploads";
  }

  return normalized;
}

/** Validate raw env values. Exported for unit tests. */
export function validateEnv(
  raw: Record<string, string | undefined>,
  options?: { nextPhase?: string | undefined },
): Env {
  const isNextBuild = options?.nextPhase === "phase-production-build";
  const parsed = baseSchema.safeParse(normalizeRawEnv(raw, isNextBuild));
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment:\n${issues}`);
  }
  const env = parsed.data;
  const isLocalUrl =
    env.APP_URL.includes("localhost") || env.APP_URL.includes("127.0.0.1");
  if (!isNextBuild && env.NODE_ENV === "production" && !isLocalUrl) {
    if (env.DATABASE_PROVIDER === "sqlite") {
      throw new Error("DATABASE_PROVIDER=sqlite is not allowed on a production host");
    }
    if (!env.APP_URL.startsWith("https://")) {
      throw new Error("APP_URL must start with https:// in production");
    }
    if (env.DATABASE_PROVIDER !== "mysql") {
      throw new Error("DATABASE_PROVIDER must be mysql in production");
    }
    if (!env.UPLOAD_DIR.startsWith("/")) {
      throw new Error("UPLOAD_DIR must be an absolute path in production");
    }
  }
  return env;
}

let cachedEnv: Env | null = null;

function getEnv(): Env {
  if (!cachedEnv) {
    cachedEnv = validateEnv(process.env, { nextPhase: process.env.NEXT_PHASE });
  }
  return cachedEnv;
}

export const env: Env = new Proxy({} as Env, {
  get(_target, prop) {
    return Reflect.get(getEnv(), prop);
  },
  has(_target, prop) {
    return Reflect.has(getEnv(), prop);
  },
  ownKeys() {
    return Reflect.ownKeys(getEnv());
  },
  getOwnPropertyDescriptor(_target, prop) {
    return Reflect.getOwnPropertyDescriptor(getEnv(), prop);
  },
});
