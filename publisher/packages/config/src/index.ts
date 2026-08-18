import { config as loadDotenv } from "dotenv";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const here = dirname(fileURLToPath(import.meta.url));
const candidates = [
  resolve(process.cwd(), ".env"),
  resolve(here, "../../../.env"),
  resolve(here, "../../../../.env"),
];

for (const file of candidates) {
  if (existsSync(file)) {
    loadDotenv({ path: file, override: false });
    break;
  }
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  TELEGRAM_BOT_TOKEN: z.string().optional().default(""),
  INSTAGRAM_ACCESS_TOKEN: z.string().optional().default(""),
  INSTAGRAM_BUSINESS_ACCOUNT_ID: z.string().optional().default(""),
  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default("7d"),
  APP_URL: z.string().default("http://localhost:3000"),
  API_URL: z.string().default("http://localhost:4000"),
  API_PORT: z.coerce.number().default(4000),
  LOG_LEVEL: z.string().default("info"),
  BCRYPT_ROUNDS: z.coerce.number().default(12),
  COOKIE_NAME: z.string().default("tap_session"),
});

export type AppConfig = z.infer<typeof envSchema>;

let cached: AppConfig | undefined;

export function loadConfig(overrides?: Partial<NodeJS.ProcessEnv>): AppConfig {
  if (cached && !overrides) {
    return cached;
  }

  const parsed = envSchema.safeParse({ ...process.env, ...overrides });
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  if (!overrides) {
    cached = parsed.data;
  }
  return parsed.data;
}

export function isProduction(): boolean {
  return loadConfig().NODE_ENV === "production";
}
