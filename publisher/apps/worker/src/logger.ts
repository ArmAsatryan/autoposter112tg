import pino from "pino";
import type { LogContext } from "@publisher/shared";
import { writeJobLog } from "@publisher/database";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  timestamp: pino.stdTimeFunctions.isoTime,
});

export async function logJob(context: LogContext): Promise<void> {
  const payload = { ...context, timestamp: context.timestamp ?? new Date().toISOString() };
  if (context.status === "failed") {
    logger.error(payload);
  } else {
    logger.info(payload);
  }

  try {
    await writeJobLog({
      jobId: context.jobId,
      jobName: String(context.jobName ?? context.operation),
      userId: context.userId,
      channelId: context.channelId,
      sourceId: context.sourceId,
      postId: context.postId,
      operation: context.operation,
      status: context.status,
      error: context.error,
      metadata: { errorCode: context.errorCode },
    });
  } catch (error) {
    logger.warn({ err: error }, "Failed to persist job log");
  }
}
