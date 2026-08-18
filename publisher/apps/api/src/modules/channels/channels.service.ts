import { z } from "zod";
import { prisma } from "@publisher/database";
import { ForbiddenError, NotFoundError, AppError } from "@publisher/shared";
import type { ChannelSummary } from "@publisher/shared";
import { TelegramClient } from "@publisher/telegram";
import { loadConfig } from "@publisher/config";

export const createChannelSchema = z.object({
  title: z.string().min(1).max(120).trim(),
  telegramChatId: z.string().min(1).max(120).trim(),
  username: z.string().max(120).trim().optional(),
  description: z.string().max(500).trim().optional(),
});

export const updateChannelSchema = z.object({
  title: z.string().min(1).max(120).trim().optional(),
  telegramChatId: z.string().min(1).max(120).trim().optional(),
  username: z.string().max(120).trim().nullable().optional(),
  description: z.string().max(500).trim().nullable().optional(),
  isActive: z.boolean().optional(),
});

export const updateSettingsSchema = z.object({
  postingEnabled: z.boolean().optional(),
  postingFrequencyMinutes: z.number().int().min(1).max(24 * 60).optional(),
  defaultPostFormat: z.enum(["HTML", "MARKDOWN_V2"]).optional(),
  maxPostsPerDay: z.number().int().min(1).max(200).optional(),
  duplicateDetectionEnabled: z.boolean().optional(),
  includeImages: z.boolean().optional(),
  includeSourceLink: z.boolean().optional(),
  includeTitle: z.boolean().optional(),
  includeSummary: z.boolean().optional(),
  autoPublish: z.boolean().optional(),
  language: z.string().min(2).max(16).optional(),
  timezone: z.string().min(1).max(64).optional(),
  imageStrategy: z.enum(["FIRST_IMAGE", "BEST_IMAGE", "ALL_IMAGES", "NO_IMAGE"]).optional(),
  customFooter: z.string().max(500).nullable().optional(),
  hashtags: z.array(z.string().max(40)).max(20).optional(),
  maxPostLength: z.number().int().min(120).max(4096).optional(),
});

function startOfUtcDay(date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export async function getOwnedChannel(channelId: string, userId: string) {
  const channel = await prisma.telegramChannel.findFirst({
    where: { id: channelId, userId },
    include: { settings: true },
  });
  if (!channel) {
    throw new NotFoundError("Channel not found");
  }
  return channel;
}

export async function assertChannelOwner(channelId: string, userId: string): Promise<void> {
  const channel = await prisma.telegramChannel.findUnique({ where: { id: channelId } });
  if (!channel) {
    throw new NotFoundError("Channel not found");
  }
  if (channel.userId !== userId) {
    throw new ForbiddenError("Channel A cannot access Channel B resources");
  }
}

export async function listChannels(userId: string): Promise<ChannelSummary[]> {
  const channels = await prisma.telegramChannel.findMany({
    where: { userId },
    include: {
      settings: true,
      _count: { select: { sources: true } },
      posts: {
        where: { status: "PUBLISHED" },
        orderBy: { publishedAt: "desc" },
        take: 1,
        select: { publishedAt: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const today = startOfUtcDay();
  const counts = await prisma.post.groupBy({
    by: ["channelId"],
    where: {
      channelId: { in: channels.map((channel) => channel.id) },
      status: "PUBLISHED",
      publishedAt: { gte: today },
    },
    _count: { _all: true },
  });
  const postsToday = new Map(counts.map((row) => [row.channelId, row._count._all]));

  return channels.map((channel) => ({
    id: channel.id,
    title: channel.title,
    username: channel.username,
    telegramChatId: channel.telegramChatId,
    description: channel.description,
    isActive: channel.isActive,
    isConnected: channel.isConnected,
    sourceCount: channel._count.sources,
    postsToday: postsToday.get(channel.id) ?? 0,
    lastPublishedAt: channel.posts[0]?.publishedAt?.toISOString() ?? null,
    autoPublish: channel.settings?.autoPublish ?? true,
    postingEnabled: channel.settings?.postingEnabled ?? true,
    createdAt: channel.createdAt.toISOString(),
  }));
}

export async function createChannel(userId: string, input: z.infer<typeof createChannelSchema>) {
  const telegramChatId = normalizeChatId(input.telegramChatId);
  try {
    return await prisma.telegramChannel.create({
      data: {
        userId,
        title: input.title,
        telegramChatId,
        username: input.username?.replace(/^@/, "") ?? extractUsername(telegramChatId),
        description: input.description,
        settings: { create: {} },
      },
      include: { settings: true },
    });
  } catch {
    throw new AppError({
      code: "VALIDATION_FAILED",
      message: "A channel with this Telegram chat is already connected",
      status: 409,
    });
  }
}

export async function updateChannel(
  userId: string,
  channelId: string,
  input: z.infer<typeof updateChannelSchema>,
) {
  await getOwnedChannel(channelId, userId);
  return prisma.telegramChannel.update({
    where: { id: channelId },
    data: {
      ...input,
      telegramChatId: input.telegramChatId ? normalizeChatId(input.telegramChatId) : undefined,
      username: input.username === undefined ? undefined : input.username?.replace(/^@/, "") ?? null,
    },
    include: { settings: true },
  });
}

export async function deleteChannel(userId: string, channelId: string): Promise<void> {
  await getOwnedChannel(channelId, userId);
  await prisma.telegramChannel.delete({ where: { id: channelId } });
}

export async function updateSettings(
  userId: string,
  channelId: string,
  input: z.infer<typeof updateSettingsSchema>,
) {
  await getOwnedChannel(channelId, userId);
  return prisma.channelSettings.update({
    where: { channelId },
    data: input,
  });
}

export async function connectChannel(userId: string, channelId: string) {
  const channel = await getOwnedChannel(channelId, userId);
  const config = loadConfig();
  if (!config.TELEGRAM_BOT_TOKEN) {
    throw new AppError({
      code: "TELEGRAM_SEND_FAILED",
      message: "TELEGRAM_BOT_TOKEN is not configured on the server",
      status: 500,
    });
  }

  const client = new TelegramClient(config.TELEGRAM_BOT_TOKEN);
  const verification = await client.verifyBotCanPost(channel.telegramChatId);
  return prisma.telegramChannel.update({
    where: { id: channel.id },
    data: {
      isConnected: true,
      isActive: true,
      telegramChatId: String(verification.chat.id),
      title: verification.chat.title ?? channel.title,
      username: verification.chat.username ?? channel.username,
      description: verification.chat.description ?? channel.description,
    },
    include: { settings: true },
  });
}

export async function getChannelDetail(userId: string, channelId: string) {
  const channel = await prisma.telegramChannel.findFirst({
    where: { id: channelId, userId },
    include: {
      settings: true,
      sources: { orderBy: { createdAt: "asc" } },
      posts: { orderBy: { createdAt: "desc" }, take: 10 },
    },
  });
  if (!channel) {
    throw new NotFoundError("Channel not found");
  }
  return channel;
}

function normalizeChatId(value: string): string {
  const trimmed = value.trim();
  if (trimmed.startsWith("@")) {
    return trimmed;
  }
  if (/^-?\d+$/.test(trimmed)) {
    return trimmed;
  }
  return `@${trimmed.replace(/^@/, "")}`;
}

function extractUsername(chatId: string): string | undefined {
  return chatId.startsWith("@") ? chatId.slice(1) : undefined;
}
