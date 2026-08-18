import { z } from "zod";
import { prisma } from "@publisher/database";
import { NotFoundError, POST_STATUSES, type PostSummary } from "@publisher/shared";
import { contentFromStoredPost, formatTelegramPost } from "@publisher/posting";
import { getOwnedChannel } from "../channels/channels.service.js";
import { enqueuePublish } from "../../queues.js";
import { loadConfig } from "@publisher/config";

export const listPostsQuerySchema = z.object({
  channelId: z.string().optional(),
  sourceId: z.string().optional(),
  status: z.enum(POST_STATUSES).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

function toSummary(post: {
  id: string;
  channelId: string;
  sourceId: string;
  title: string | null;
  content: string;
  formattedContent: string | null;
  originalUrl: string;
  imageUrl: string | null;
  imageUrls: string[];
  status: (typeof POST_STATUSES)[number];
  telegramMessageId: string | null;
  errorMessage: string | null;
  errorCode: string | null;
  publishedAt: Date | null;
  createdAt: Date;
  channel: { title: string };
  source: { name: string };
}): PostSummary {
  return {
    id: post.id,
    channelId: post.channelId,
    channelTitle: post.channel.title,
    sourceId: post.sourceId,
    sourceName: post.source.name,
    title: post.title,
    content: post.content,
    formattedContent: post.formattedContent,
    originalUrl: post.originalUrl,
    imageUrl: post.imageUrl,
    imageUrls: post.imageUrls,
    status: post.status,
    telegramMessageId: post.telegramMessageId,
    errorMessage: post.errorMessage,
    errorCode: post.errorCode,
    publishedAt: post.publishedAt?.toISOString() ?? null,
    createdAt: post.createdAt.toISOString(),
  };
}

export async function listPosts(userId: string, query: z.infer<typeof listPostsQuerySchema>) {
  const where = {
    channel: { userId },
    ...(query.channelId ? { channelId: query.channelId } : {}),
    ...(query.sourceId ? { sourceId: query.sourceId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.from || query.to
      ? {
          createdAt: {
            ...(query.from ? { gte: new Date(query.from) } : {}),
            ...(query.to ? { lte: new Date(query.to) } : {}),
          },
        }
      : {}),
  };

  const [total, items] = await Promise.all([
    prisma.post.count({ where }),
    prisma.post.findMany({
      where,
      include: { channel: { select: { title: true } }, source: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ]);

  return {
    items: items.map(toSummary),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export async function getOwnedPost(postId: string, userId: string) {
  const post = await prisma.post.findFirst({
    where: { id: postId, channel: { userId } },
    include: {
      channel: { include: { settings: true } },
      source: true,
    },
  });
  if (!post) {
    throw new NotFoundError("Post not found");
  }
  return post;
}

export async function previewPost(postId: string, userId: string) {
  const post = await getOwnedPost(postId, userId);
  const settings = post.channel.settings;
  if (!settings) {
    throw new NotFoundError("Channel settings not found");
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
  return { post: toSummary({ ...post, channel: { title: post.channel.title }, source: { name: post.source.name } }), formatted };
}

export async function publishPost(postId: string, userId: string) {
  const post = await getOwnedPost(postId, userId);
  await prisma.post.update({
    where: { id: post.id },
    data: { status: "QUEUED", errorMessage: null, errorCode: null },
  });
  const jobId = await enqueuePublish(loadConfig().REDIS_URL, {
    postId: post.id,
    channelId: post.channelId,
    sourceId: post.sourceId,
    userId,
    force: true,
  });
  return { jobId };
}

export async function skipPost(postId: string, userId: string) {
  const post = await getOwnedPost(postId, userId);
  return prisma.post.update({
    where: { id: post.id },
    data: { status: "SKIPPED", errorMessage: null },
  });
}

export async function deletePost(postId: string, userId: string): Promise<void> {
  await getOwnedPost(postId, userId);
  await prisma.post.delete({ where: { id: postId } });
}

export async function assertPostCannotTargetOtherChannel(
  postChannelId: string,
  requestedChannelId: string | undefined,
): Promise<void> {
  if (requestedChannelId && requestedChannelId !== postChannelId) {
    throw new NotFoundError("Post does not belong to this channel");
  }
}

export { getOwnedChannel };
