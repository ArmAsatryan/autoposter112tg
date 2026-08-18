import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadEnvFile(filePath: string): void {
  if (!existsSync(filePath)) {
    return;
  }

  for (const rawLine of readFileSync(filePath, "utf8").split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const separator = line.indexOf("=");
    if (separator === -1) {
      continue;
    }

    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, "");
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(path.join(rootDir, ".env"));

const flags = new Set(process.argv.slice(2));

export const config = {
  rootDir,
  dryRun: flags.has("--dry-run"),
  seed: flags.has("--seed"),
  backfill: flags.has("--backfill"),
  force: flags.has("--force"),
  telegramToken: process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "",
  telegramChannel: process.env.TELEGRAM_CHANNEL?.trim() || "@firebirdai",
  firebirdBaseUrl: "https://www.firebird.ai",
  linkedinCompanyUrl: "https://www.linkedin.com/company/fire-bird-ai/posts/?feedView=all",
  linkedinRssUrl: process.env.LINKEDIN_RSS_URL?.trim() ?? "",
  recentWindowDays: 14,
};

export function requireTelegramToken(): string {
  if (config.dryRun || config.seed) {
    return config.telegramToken;
  }

  if (!config.telegramToken) {
    throw new Error(
      "TELEGRAM_BOT_TOKEN is required. Copy telegram/env.example to telegram/.env and add the BotFather token.",
    );
  }

  return config.telegramToken;
}
