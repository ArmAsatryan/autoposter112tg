import { prisma } from "@publisher/database";
import { JOB_NAMES } from "@publisher/shared";
import { shouldRetry } from "@publisher/posting";
import { logJob } from "../logger.js";
import type { createQueues } from "../queues.js";

export async function handleRetryFailed(queues: ReturnType<typeof createQueues>): Promise<void> {
  const failed = await prisma.post.findMany({
    where: {
      status: "FAILED",
      retryCount: { lt: 5 },
      errorCode: { notIn: ["TELEGRAM_PERMISSION_ERROR", "SOURCE_INVALID", "SOURCE_NOT_CONFIGURED", "VALIDATION_FAILED", "DUPLICATE_CONTENT"] },
    },
    include: { channel: true },
    take: 25,
    orderBy: { updatedAt: "asc" },
  });

  for (const post of failed) {
    if (!shouldRetry(post.errorCode ?? undefined, post.retryCount + 1)) {
      continue;
    }
    await queues.telegramPublish.add(JOB_NAMES.retryFailedPost, {
      postId: post.id,
      channelId: post.channelId,
      sourceId: post.sourceId,
      userId: post.channel.userId,
      attempt: post.retryCount + 1,
    });
    await logJob({
      operation: JOB_NAMES.retryFailedPost,
      jobName: JOB_NAMES.retryFailedPost,
      status: "started",
      userId: post.channel.userId,
      channelId: post.channelId,
      sourceId: post.sourceId,
      postId: post.id,
    });
  }
}

export async function scheduleDueSources(queues: ReturnType<typeof createQueues>): Promise<void> {
  const sources = await prisma.source.findMany({
    where: { isActive: true, channel: { isActive: true } },
    include: { channel: true },
  });

  const now = Date.now();
  for (const source of sources) {
    const intervalMs = source.fetchIntervalMinutes * 60_000;
    const last = source.lastCheckedAt?.getTime() ?? 0;
    if (now - last < intervalMs) {
      continue;
    }
    await queues.sourceFetch.add(
      JOB_NAMES.sourceFetch,
      {
        sourceId: source.id,
        channelId: source.channelId,
        userId: source.channel.userId,
      },
      { jobId: `sched-${source.id}-${Math.floor(now / intervalMs)}` },
    );
  }
}
