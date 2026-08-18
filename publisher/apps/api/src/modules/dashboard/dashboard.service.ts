import { prisma } from "@publisher/database";
import type { DashboardStats } from "@publisher/shared";

function startOfUtcDay(date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export async function getDashboard(userId: string): Promise<DashboardStats> {
  const today = startOfUtcDay();
  const [totalChannels, activeSources, postsPublishedToday, postsQueued, failedPosts, recentActivity] =
    await Promise.all([
      prisma.telegramChannel.count({ where: { userId } }),
      prisma.source.count({ where: { isActive: true, channel: { userId } } }),
      prisma.post.count({
        where: { channel: { userId }, status: "PUBLISHED", publishedAt: { gte: today } },
      }),
      prisma.post.count({ where: { channel: { userId }, status: { in: ["QUEUED", "PROCESSED"] } } }),
      prisma.post.count({ where: { channel: { userId }, status: "FAILED" } }),
      prisma.jobLog.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 12,
      }),
    ]);

  return {
    totalChannels,
    activeSources,
    postsPublishedToday,
    postsQueued,
    failedPosts,
    recentActivity: recentActivity.map((item) => ({
      id: item.id,
      operation: item.operation,
      status: item.status,
      channelId: item.channelId,
      sourceId: item.sourceId,
      postId: item.postId,
      error: item.error,
      createdAt: item.createdAt.toISOString(),
    })),
  };
}
