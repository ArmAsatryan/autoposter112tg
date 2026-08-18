import { prisma } from "@publisher/database";
import { AppError, JOB_NAMES, type TelegramPublishJobData } from "@publisher/shared";
import {
  formatTelegramPost,
  contentFromStoredPost,
  prepareTelegramPhoto,
  prepareTelegramVideo,
  shouldRetry,
  startOfDayInTimezone,
  postingFrequencyDelayMs,
} from "@publisher/posting";
import { TelegramClient, type TelegramMediaFile, type TelegramMessage } from "@publisher/telegram";
import { loadConfig } from "@publisher/config";
import { logJob } from "../logger.js";
import type { createQueues } from "../queues.js";

function waitMinutesLabel(delayMs: number): string {
  const minutes = Math.max(1, Math.ceil(delayMs / 60_000));
  return `${minutes} min`;
}

export async function handleTelegramPublish(
  data: TelegramPublishJobData,
  jobId: string | undefined,
  queues: ReturnType<typeof createQueues>,
): Promise<void> {
  const post = await prisma.post.findFirst({
    where: { id: data.postId, channelId: data.channelId },
    include: { channel: { include: { settings: true } } },
  });

  if (!post || post.channel.userId !== data.userId) {
    await logJob({
      operation: JOB_NAMES.telegramPublish,
      jobName: JOB_NAMES.telegramPublish,
      status: "failed",
      jobId,
      ...data,
      error: "Refusing to publish: post/channel/user mismatch",
      errorCode: "FORBIDDEN",
    });
    return;
  }

  if (post.status === "PUBLISHED") {
    return;
  }

  const settings = post.channel.settings;
  if (!settings) {
    throw new Error("Channel settings missing");
  }

  const force = Boolean(data.force);

  if ((!settings.postingEnabled || !post.channel.isActive) && !force) {
    await prisma.post.update({
      where: { id: post.id },
      data: { status: "PROCESSED", errorCode: "CHANNEL_PAUSED", errorMessage: "Channel publishing is paused" },
    });
    await logJob({
      operation: JOB_NAMES.telegramPublish,
      jobName: JOB_NAMES.telegramPublish,
      status: "skipped",
      jobId,
      ...data,
      errorCode: "CHANNEL_PAUSED",
    });
    return;
  }

  if (!post.channel.isActive) {
    await prisma.post.update({
      where: { id: post.id },
      data: {
        status: "FAILED",
        errorCode: "CHANNEL_PAUSED",
        errorMessage: "Channel is inactive. Activate it before publishing.",
      },
    });
    return;
  }

  if (!post.channel.isConnected) {
    await prisma.post.update({
      where: { id: post.id },
      data: {
        status: "FAILED",
        errorCode: "TELEGRAM_PERMISSION_ERROR",
        errorMessage: "Channel is not connected. Add the bot as an administrator and verify the channel.",
      },
    });
    await logJob({
      operation: JOB_NAMES.telegramPublish,
      jobName: JOB_NAMES.telegramPublish,
      status: "failed",
      jobId,
      ...data,
      error: "Channel is not connected",
      errorCode: "TELEGRAM_PERMISSION_ERROR",
    });
    return;
  }

  const since = startOfDayInTimezone(new Date(), settings.timezone);
  const publishedToday = await prisma.post.count({
    where: {
      channelId: post.channelId,
      status: "PUBLISHED",
      publishedAt: { gte: since },
    },
  });
  if (!force && publishedToday >= settings.maxPostsPerDay) {
    await prisma.post.update({
      where: { id: post.id },
      data: { status: "PROCESSED", errorCode: "CHANNEL_DAILY_LIMIT", errorMessage: "Daily publish limit reached" },
    });
    await logJob({
      operation: JOB_NAMES.telegramPublish,
      jobName: JOB_NAMES.telegramPublish,
      status: "skipped",
      jobId,
      ...data,
      errorCode: "CHANNEL_DAILY_LIMIT",
    });
    return;
  }

  if (!force) {
    const lastPublished = await prisma.post.findFirst({
      where: { channelId: post.channelId, status: "PUBLISHED", publishedAt: { not: null } },
      orderBy: { publishedAt: "desc" },
    });
    const delayMs = postingFrequencyDelayMs(lastPublished?.publishedAt, settings.postingFrequencyMinutes);
    if (delayMs > 0) {
      await prisma.post.update({
        where: { id: post.id },
        data: {
          status: "QUEUED",
          errorCode: "CHANNEL_FREQUENCY",
          errorMessage: `Waiting ${waitMinutesLabel(delayMs)} for posting frequency`,
        },
      });
      await queues.telegramPublish.add(
        JOB_NAMES.telegramPublish,
        {
          postId: data.postId,
          channelId: data.channelId,
          sourceId: data.sourceId,
          userId: data.userId,
        },
        { delay: delayMs, jobId: `publish-${data.postId}-${Date.now()}` },
      );
      await logJob({
        operation: JOB_NAMES.telegramPublish,
        jobName: JOB_NAMES.telegramPublish,
        status: "skipped",
        jobId,
        ...data,
        errorCode: "CHANNEL_FREQUENCY",
        error: `Rescheduled in ${delayMs}ms`,
      });
      return;
    }
  }

  const formatted = formatTelegramPost(contentFromStoredPost(post), {
      channelId: settings.channelId,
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

  const config = loadConfig();
  const client = new TelegramClient(config.TELEGRAM_BOT_TOKEN);
  const chatId = post.channel.telegramChatId;

  try {
    const files = await preparePublishMedia(formatted.mediaItems, formatted.imageUrls);
    const message = await sendTelegramPost(client, chatId, formatted, files);

    await prisma.post.update({
      where: { id: post.id },
      data: {
        status: "PUBLISHED",
        publishedAt: new Date(),
        telegramMessageId: String(message.message_id),
        formattedContent: formatted.text,
        errorMessage: null,
        errorCode: null,
      },
    });
    await logJob({
      operation: JOB_NAMES.telegramPublish,
      jobName: JOB_NAMES.telegramPublish,
      status: "success",
      jobId,
      ...data,
      telegramMessageId: message.message_id,
      telegramChatId: chatId,
    });
  } catch (error) {
    const appError = error instanceof AppError ? error : new AppError({
      code: "TELEGRAM_SEND_FAILED",
      message: error instanceof Error ? error.message : "Publish failed",
      retryable: true,
    });
    const attempt = (data.attempt ?? 0) + 1;
    const retry = shouldRetry(String(appError.code), attempt);
    await prisma.post.update({
      where: { id: post.id },
      data: {
        status: "FAILED",
        errorCode: String(appError.code),
        errorMessage: appError.message,
        retryCount: { increment: 1 },
      },
    });
    await logJob({
      operation: JOB_NAMES.telegramPublish,
      jobName: JOB_NAMES.telegramPublish,
      status: "failed",
      jobId,
      ...data,
      error: appError.message,
      errorCode: String(appError.code),
    });
    if (!retry || !appError.retryable) {
      return;
    }
    throw appError;
  }
}

async function sendTelegramPost(
  client: TelegramClient,
  chatId: string,
  formatted: { text: string; caption: string; parseMode: "HTML" | "MarkdownV2" },
  files: TelegramMediaFile[],
): Promise<TelegramMessage> {
  if (files.length >= 2) {
    const messages = await client.sendMediaGroup({
      chatId,
      caption: formatted.caption,
      parseMode: formatted.parseMode,
      media: files,
    });
    const first = messages[0];
    if (!first) {
      throw new Error("Telegram did not return a media group message");
    }
    return first;
  }

  const only = files[0];
  if (only?.kind === "video") {
    return client.sendVideo({
      chatId,
      caption: formatted.caption,
      parseMode: formatted.parseMode,
      video: only,
    });
  }
  if (only?.kind === "photo") {
    return client.sendPhoto({
      chatId,
      caption: formatted.caption,
      parseMode: formatted.parseMode,
      photo: only,
    });
  }

  return client.sendMessage({
    chatId,
    text: formatted.text,
    parseMode: formatted.parseMode,
  });
}

async function preparePublishMedia(
  items: Array<{
    kind: "photo" | "video";
    url: string;
    width?: number;
    height?: number;
    duration?: number;
    thumbnailUrl?: string;
    dashVideoUrl?: string;
    dashAudioUrl?: string;
  }>,
  fallbackImageUrls: string[],
): Promise<TelegramMediaFile[]> {
  const prepared = await Promise.all(
    items.map(async (item) => {
      try {
        if (item.kind === "video") {
          const video = await prepareTelegramVideo(item);
          return video ? { kind: "video" as const, ...video } : undefined;
        }
        const photo = await prepareTelegramPhoto(item.url);
        return photo ? { kind: "photo" as const, ...photo } : undefined;
      } catch {
        return undefined;
      }
    }),
  );

  const files = prepared.filter((file): file is TelegramMediaFile => Boolean(file));
  if (files.length > 0) {
    return files;
  }

  const fallback = fallbackImageUrls[0];
  if (!fallback) {
    return [];
  }
  const photo = await prepareTelegramPhoto(fallback).catch(() => undefined);
  return photo ? [{ kind: "photo", ...photo }] : [];
}
