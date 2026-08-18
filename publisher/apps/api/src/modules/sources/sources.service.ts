import { z } from "zod";
import { prisma, type Prisma } from "@publisher/database";
import { SOURCE_TYPES, AppError, NotFoundError, type SourceSummary } from "@publisher/shared";
import { getAdapter } from "@publisher/source-adapters";
import { getOwnedChannel } from "../channels/channels.service.js";
import { enqueueSourceFetch } from "../../queues.js";
import { loadConfig } from "@publisher/config";

export const createSourceSchema = z.object({
  type: z.enum(SOURCE_TYPES),
  name: z.string().min(1).max(160).trim(),
  url: z.string().url(),
  fetchIntervalMinutes: z.number().int().min(5).max(24 * 60).optional(),
  isActive: z.boolean().optional(),
  config: z.record(z.unknown()).optional(),
});

export const updateSourceSchema = createSourceSchema.partial();

function toSourceRecord(source: {
  id: string;
  channelId: string;
  type: (typeof SOURCE_TYPES)[number];
  name: string;
  url: string;
  isActive: boolean;
  fetchIntervalMinutes: number;
  config: Prisma.JsonValue | null;
}) {
  return {
    id: source.id,
    channelId: source.channelId,
    type: source.type,
    name: source.name,
    url: source.url,
    isActive: source.isActive,
    fetchIntervalMinutes: source.fetchIntervalMinutes,
    config: (source.config as Record<string, unknown> | null) ?? null,
  };
}

export async function listSources(userId: string, channelId?: string): Promise<SourceSummary[]> {
  const sources = await prisma.source.findMany({
    where: {
      channel: { userId },
      ...(channelId ? { channelId } : {}),
    },
    include: {
      channel: { select: { title: true } },
      _count: {
        select: {
          posts: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const published = await prisma.post.groupBy({
    by: ["sourceId"],
    where: {
      sourceId: { in: sources.map((source) => source.id) },
      status: "PUBLISHED",
    },
    _count: { _all: true },
  });
  const publishedMap = new Map(published.map((row) => [row.sourceId, row._count._all]));

  return sources.map((source) => ({
    id: source.id,
    channelId: source.channelId,
    channelTitle: source.channel.title,
    type: source.type,
    name: source.name,
    url: source.url,
    isActive: source.isActive,
    fetchIntervalMinutes: source.fetchIntervalMinutes,
    lastCheckedAt: source.lastCheckedAt?.toISOString() ?? null,
    lastSuccessfulFetchAt: source.lastSuccessfulFetchAt?.toISOString() ?? null,
    lastError: source.lastError,
    discoveredCount: source._count.posts,
    publishedCount: publishedMap.get(source.id) ?? 0,
    createdAt: source.createdAt.toISOString(),
  }));
}

export async function getOwnedSource(sourceId: string, userId: string) {
  const source = await prisma.source.findFirst({
    where: { id: sourceId, channel: { userId } },
    include: { channel: true },
  });
  if (!source) {
    throw new NotFoundError("Source not found");
  }
  return source;
}

export async function createSource(
  userId: string,
  channelId: string,
  input: z.infer<typeof createSourceSchema>,
) {
  const channel = await getOwnedChannel(channelId, userId);
  const adapter = getAdapter({ type: input.type, url: input.url });
  const validation = await adapter.validate(input);
  if (!validation.ok) {
    throw new AppError({
      code: "SOURCE_INVALID",
      message: validation.message ?? "Source validation failed",
    });
  }

  const source = await prisma.source.create({
    data: {
      channelId: channel.id,
      type: input.type,
      name: input.name || validation.name || input.url,
      url: input.url,
      fetchIntervalMinutes: input.fetchIntervalMinutes ?? 15,
      isActive: input.isActive ?? true,
      config: input.config as Prisma.InputJsonValue | undefined,
    },
  });

  if (source.isActive) {
    await enqueueSourceFetch(loadConfig().REDIS_URL, {
      sourceId: source.id,
      channelId: channel.id,
      userId,
    });
  }

  return source;
}

export async function updateSource(
  userId: string,
  sourceId: string,
  input: z.infer<typeof updateSourceSchema>,
) {
  const existing = await getOwnedSource(sourceId, userId);
  if (input.url || input.type) {
    const adapter = getAdapter({
      type: input.type ?? existing.type,
      url: input.url ?? existing.url,
    });
    const validation = await adapter.validate({
      type: input.type ?? existing.type,
      url: input.url ?? existing.url,
      name: input.name ?? existing.name,
      config: input.config ?? (existing.config as Record<string, unknown> | null),
    });
    if (!validation.ok) {
      throw new AppError({
        code: "SOURCE_INVALID",
        message: validation.message ?? "Source validation failed",
      });
    }
  }

  return prisma.source.update({
    where: { id: sourceId },
    data: {
      ...input,
      config: input.config as Prisma.InputJsonValue | undefined,
    },
  });
}

export async function deleteSource(userId: string, sourceId: string): Promise<void> {
  await getOwnedSource(sourceId, userId);
  await prisma.source.delete({ where: { id: sourceId } });
}

export async function testSource(userId: string, sourceId: string) {
  const source = await getOwnedSource(sourceId, userId);
  const adapter = getAdapter(toSourceRecord(source));
  const validation = await adapter.validate(toSourceRecord(source));
  if (!validation.ok) {
    await prisma.source.update({
      where: { id: source.id },
      data: { lastError: validation.message ?? "Validation failed", lastCheckedAt: new Date() },
    });
    return validation;
  }

  const items = await adapter.fetch(toSourceRecord(source));
  await prisma.source.update({
    where: { id: source.id },
    data: {
      lastCheckedAt: new Date(),
      lastSuccessfulFetchAt: new Date(),
      lastError: null,
    },
  });
  return {
    ...validation,
    sampleCount: items.length,
    lastPublishedTitle: items[0]?.title ?? validation.lastPublishedTitle,
  };
}

export async function validateSourceInput(input: z.infer<typeof createSourceSchema>) {
  const adapter = getAdapter({ type: input.type, url: input.url });
  return adapter.validate(input);
}

export async function fetchSourceNow(userId: string, sourceId: string) {
  const source = await getOwnedSource(sourceId, userId);
  const jobId = await enqueueSourceFetch(loadConfig().REDIS_URL, {
    sourceId: source.id,
    channelId: source.channelId,
    userId,
  });
  return { jobId };
}
