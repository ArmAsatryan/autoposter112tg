import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export async function writeJobLog(input: {
  jobId?: string;
  jobName: string;
  userId?: string;
  channelId?: string;
  sourceId?: string;
  postId?: string;
  operation: string;
  status: string;
  error?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await prisma.jobLog.create({
    data: {
      jobId: input.jobId,
      jobName: input.jobName,
      userId: input.userId,
      channelId: input.channelId,
      sourceId: input.sourceId,
      postId: input.postId,
      operation: input.operation,
      status: input.status,
      error: input.error,
      metadata: input.metadata,
    },
  });
}

export * from "@prisma/client";
