import "dotenv/config";
import path from "node:path";

export const MAX_TIMEOUT_MS = 2_147_483_647;
export const DEFAULT_MAX_BOOKS = 1_000;

interface BoundedIntOptions {
  fallback: number;
  min: number;
  max: number;
}

export function readBoundedInt(
  env: NodeJS.ProcessEnv,
  name: string,
  { fallback, min, max }: BoundedIntOptions,
): number {
  const raw = env[name];

  if (raw === undefined || raw === "") {
    return fallback;
  }

  if (!/^\d+$/.test(raw)) {
    throw new Error(
      `Invalid ${name}: expected an integer between ${min} and ${max}, received "${raw}"`,
    );
  }

  const value = Number(raw);

  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(
      `Invalid ${name}: expected an integer between ${min} and ${max}, received "${raw}"`,
    );
  }

  return value;
}

export interface AppConfig {
  readonly nodeEnv: string;
  readonly port: number;
  readonly dbPath: string;
  readonly seedPath: string;
  readonly rateLimitWindowMs: number;
  readonly rateLimitMax: number;
  readonly maxBooks: number;
  readonly trustProxy: boolean;
}

export function loadConfig(
  env: NodeJS.ProcessEnv = process.env,
  projectRoot: string = process.cwd(),
): AppConfig {
  return {
    nodeEnv: env.NODE_ENV ?? "development",
    port: readBoundedInt(env, "PORT", { fallback: 3000, min: 1, max: 65535 }),
    dbPath: path.resolve(projectRoot, env.DB_PATH ?? "data/db.json"),
    seedPath: path.resolve(projectRoot, env.SEED_PATH ?? "data/books.seed.json"),
    rateLimitWindowMs: readBoundedInt(env, "RATE_LIMIT_WINDOW_MS", {
      fallback: 15 * 60 * 1000,
      min: 1,
      max: MAX_TIMEOUT_MS,
    }),
    rateLimitMax: readBoundedInt(env, "RATE_LIMIT_MAX", {
      fallback: 100,
      min: 1,
      max: MAX_TIMEOUT_MS,
    }),
    maxBooks: readBoundedInt(env, "MAX_BOOKS", {
      fallback: DEFAULT_MAX_BOOKS,
      min: 1,
      max: MAX_TIMEOUT_MS,
    }),
    trustProxy: env.TRUST_PROXY === "true",
  };
}

export const config: AppConfig = loadConfig();

export const isProduction = config.nodeEnv === "production";
export const isTest = config.nodeEnv === "test";
