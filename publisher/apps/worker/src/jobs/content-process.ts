import { prisma } from "@publisher/database";
import { JOB_NAMES, type ContentProcessJobData } from "@publisher/shared";
import { contentFromStoredPost, formatTelegramPost } from "@publisher/posting";
import { logJob } from "../logger.js";
import type { createQueues } from "../queues.js";

export async function handleContentProcess(
  data: ContentProcessJobData,
  jobId: string | undefined,
  queues: ReturnType<typeof createQueues>,
): Promise<void> {
  const post = await prisma.post.findFirst({
    where: { id: data.postId, channelId: data.channelId, sourceId: data.sourceId },
    include: { channel: { include: { settings: true, user: true } } },
  });

  if (!post || post.channel.userId !== data.userId) {
    await logJob({
      operation: JOB_NAMES.contentProcess,
      jobName: JOB_NAMES.contentProcess,
      status: "failed",
      jobId,
      ...data,
      error: "Post does not belong to the expected user/channel/source",
      errorCode: "FORBIDDEN",
    });
    return;
  }

  const settings = post.channel.settings;
  if (!settings) {
    throw new Error("Channel settings missing");
  }

  const formatted = formatTelegramPost(contentFromStoredPost(post), {
      channelId: post.channelId,
      postingEnabled: settings.postingEnabled,
      postingFrequencyMinutes: settings.postingFrequencyMinutes,
      defaultPostFormat: settings.defaultPostFormat,
      maxPostsPerDay: settings.maxPostsPerDay,
      duplicateDetectionEnabled: settings.duplicateDetectionEnabled,
      includeImages: settings.includeImages,
      includeSourceLink: settings.includeSourceLink,
      includeTitle: settings.includeTitle,
      includeSummary: settings.includeSummary,
      autoPublish: settings.autoPublish,
      language: settings.language,
      timezone: settings.timezone,
      imageStrategy: settings.imageStrategy,
      customFooter: settings.customFooter,
      hashtags: settings.hashtags,
      maxPostLength: settings.maxPostLength,
    },
  );

  const nextStatus = settings.autoPublish && settings.postingEnabled ? "QUEUED" : "PROCESSED";
  await prisma.post.update({
    where: { id: post.id },
    data: {
      formattedContent: formatted.text,
      imageUrl: formatted.imageUrls[0] ?? post.imageUrl,
      status: nextStatus,
    },
  });

  if (nextStatus === "QUEUED") {
    await queues.telegramPublish.add(JOB_NAMES.telegramPublish, {
      postId: post.id,
      channelId: post.channelId,
      sourceId: post.sourceId,
      userId: data.userId,
    });
  }

  await logJob({
    operation: JOB_NAMES.contentProcess,
    jobName: JOB_NAMES.contentProcess,
    status: "success",
    jobId,
    ...data,
    nextStatus,
  });
}
