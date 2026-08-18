import { prisma, type Prisma } from "@publisher/database";
import { AppError, JOB_NAMES, type NormalizedContent, type SourceFetchJobData } from "@publisher/shared";
import { getAdapter } from "@publisher/source-adapters";
import { buildDedupeKeys, isUniqueConstraintError, similarityDuplicate } from "@publisher/posting";
import { logJob } from "../logger.js";
import type { createQueues } from "../queues.js";

export async function handleSourceFetch(
  data: SourceFetchJobData,
  jobId: string | undefined,
  queues: ReturnType<typeof createQueues>,
): Promise<void> {
  const source = await prisma.source.findFirst({
    where: { id: data.sourceId, channelId: data.channelId, channel: { userId: data.userId } },
    include: { channel: { include: { settings: true } } },
  });

  if (!source) {
    await logJob({
      operation: JOB_NAMES.sourceFetch,
      jobName: JOB_NAMES.sourceFetch,
      status: "failed",
      jobId,
      ...data,
      error: "Source not found for this user/channel",
      errorCode: "NOT_FOUND",
    });
    return;
  }

  await prisma.source.update({
    where: { id: source.id },
    data: { lastCheckedAt: new Date() },
  });

  try {
    const adapter = getAdapter({
      id: source.id,
      channelId: source.channelId,
      type: source.type,
      name: source.name,
      url: source.url,
      isActive: source.isActive,
      fetchIntervalMinutes: source.fetchIntervalMinutes,
      config: (source.config as Record<string, unknown> | null) ?? null,
    });
    const rawItems = await adapter.fetch({
      id: source.id,
      channelId: source.channelId,
      type: source.type,
      name: source.name,
      url: source.url,
      isActive: source.isActive,
      fetchIntervalMinutes: source.fetchIntervalMinutes,
      config: (source.config as Record<string, unknown> | null) ?? null,
    });

    let created = 0;
    for (const raw of rawItems) {
      const normalized = await adapter.normalize(
        {
          id: source.id,
          channelId: source.channelId,
          type: source.type,
          name: source.name,
          url: source.url,
          isActive: source.isActive,
          fetchIntervalMinutes: source.fetchIntervalMinutes,
          config: (source.config as Record<string, unknown> | null) ?? null,
        },
        raw,
      );
      const inserted = await persistDiscoveredPost(normalized, source);
      if (inserted) {
        created += 1;
        await queues.contentProcess.add(JOB_NAMES.contentProcess, {
          postId: inserted.id,
          channelId: source.channelId,
          sourceId: source.id,
          userId: data.userId,
        });
      }
    }

    await prisma.source.update({
      where: { id: source.id },
      data: { lastSuccessfulFetchAt: new Date(), lastError: null },
    });
    await logJob({
      operation: JOB_NAMES.sourceFetch,
      jobName: JOB_NAMES.sourceFetch,
      status: "success",
      jobId,
      ...data,
      discovered: rawItems.length,
      created,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Source fetch failed";
    const code = error instanceof AppError ? error.code : "SOURCE_FETCH_FAILED";
    await prisma.source.update({
      where: { id: source.id },
      data: { lastError: message },
    });
    await logJob({
      operation: JOB_NAMES.sourceFetch,
      jobName: JOB_NAMES.sourceFetch,
      status: "failed",
      jobId,
      ...data,
      error: message,
      errorCode: String(code),
    });
    throw error;
  }
}

async function persistDiscoveredPost(
  content: NormalizedContent,
  source: { id: string; channelId: string; channel: { settings: { duplicateDetectionEnabled: boolean } | null } },
) {
  const keys = buildDedupeKeys(content);
  const duplicateEnabled = source.channel.settings?.duplicateDetectionEnabled ?? true;

  if (duplicateEnabled) {
    const recent = await prisma.post.findMany({
      where: { channelId: source.channelId, createdAt: { gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) } },
      select: { title: true, content: true },
      take: 50,
      orderBy: { createdAt: "desc" },
    });
    if (similarityDuplicate({ title: content.title, text: content.text }, recent)) {
      return null;
    }
  }

  try {
    return await prisma.post.create({
      data: {
        channelId: source.channelId,
        sourceId: source.id,
        externalId: content.externalId,
        title: content.title,
        content: content.text,
        originalUrl: keys.originalUrl,
        imageUrl: content.imageUrls[0],
        imageUrls: content.imageUrls,
        contentHash: keys.contentHash,
        author: content.author,
        sourcePublishedAt: content.publishedAt,
        status: "DISCOVERED",
        metadata: storedMetadata(content),
      },
    });
  } catch (error) {
    if (!isUniqueConstraintError(error)) {
      throw error;
    }
    return refreshUnpublishedMedia(content, source, keys.originalUrl);
  }
}

function storedMetadata(content: NormalizedContent): Prisma.InputJsonValue | undefined {
  const metadata = {
    ...(content.metadata ?? {}),
    ...(content.mediaItems && content.mediaItems.length > 0 ? { mediaItems: content.mediaItems } : {}),
  };
  return Object.keys(metadata).length > 0 ? (metadata as Prisma.InputJsonValue) : undefined;
}

async function refreshUnpublishedMedia(
  content: NormalizedContent,
  source: { id: string; channelId: string },
  originalUrl: string,
) {
  const existing = await prisma.post.findFirst({
    where: {
      OR: [
        { sourceId: source.id, externalId: content.externalId },
        { channelId: source.channelId, originalUrl },
      ],
    },
  });
  if (!existing || existing.status === "PUBLISHED" || existing.status === "SKIPPED") {
    return null;
  }

  const nextMeta = storedMetadata(content);
  const sameImages = JSON.stringify(existing.imageUrls) === JSON.stringify(content.imageUrls);
  const sameMeta = JSON.stringify(existing.metadata ?? null) === JSON.stringify(nextMeta ?? null);
  if (sameImages && sameMeta) {
    return null;
  }

  return prisma.post.update({
    where: { id: existing.id },
    data: {
      imageUrls: content.imageUrls,
      imageUrl: content.imageUrls[0] ?? existing.imageUrl,
      metadata: nextMeta,
      status: existing.status === "FAILED" ? existing.status : "DISCOVERED",
    },
  });
}
