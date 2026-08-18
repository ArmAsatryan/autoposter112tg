import pino from "pino";
import type { LogContext } from "@publisher/shared";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: ["password", "passwordHash", "token", "TELEGRAM_BOT_TOKEN", "req.headers.authorization"],
    censor: "[redacted]",
  },
});

export function logOperation(context: LogContext): void {
  const payload = {
    ...context,
    timestamp: context.timestamp ?? new Date().toISOString(),
  };
  if (context.status === "failed") {
    logger.error(payload);
    return;
  }
  logger.info(payload);
}
