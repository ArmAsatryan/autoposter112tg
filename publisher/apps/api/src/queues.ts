import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { JOB_NAMES } from "@publisher/shared";
import type { ContentProcessJobData, SourceFetchJobData, TelegramPublishJobData } from "@publisher/shared";

let connection: Redis | undefined;
const queues = new Map<string, Queue>();

export function getRedis(url: string): Redis {
  if (!connection) {
    connection = new Redis(url, { maxRetriesPerRequest: null });
  }
  return connection;
}

function queue<T>(name: string, redisUrl: string): Queue<T> {
  const existing = queues.get(name);
  if (existing) {
    return existing as Queue<T>;
  }
  const created = new Queue<T>(name, { connection: getRedis(redisUrl) });
  queues.set(name, created);
  return created;
}

export function sourceFetchQueue(redisUrl: string): Queue<SourceFetchJobData> {
  return queue(JOB_NAMES.sourceFetch, redisUrl);
}

export function contentProcessQueue(redisUrl: string): Queue<ContentProcessJobData> {
  return queue(JOB_NAMES.contentProcess, redisUrl);
}

export function telegramPublishQueue(redisUrl: string): Queue<TelegramPublishJobData> {
  return queue(JOB_NAMES.telegramPublish, redisUrl);
}

export async function enqueueSourceFetch(
  redisUrl: string,
  data: SourceFetchJobData,
): Promise<string | undefined> {
  const job = await sourceFetchQueue(redisUrl).add(JOB_NAMES.sourceFetch, data, {
    jobId: `fetch-${data.sourceId}-${Date.now()}`,
    attempts: 3,
    backoff: { type: "exponential", delay: 15_000 },
    removeOnComplete: 200,
    removeOnFail: 200,
  });
  return job.id;
}

export async function enqueuePublish(
  redisUrl: string,
  data: TelegramPublishJobData,
  delayMs = 0,
): Promise<string | undefined> {
  const job = await telegramPublishQueue(redisUrl).add(JOB_NAMES.telegramPublish, data, {
    jobId: `publish-${data.postId}-${Date.now()}`,
    delay: delayMs,
    attempts: 5,
    backoff: { type: "exponential", delay: 10_000 },
    removeOnComplete: 200,
    removeOnFail: 200,
  });
  return job.id;
}

export async function closeQueues(): Promise<void> {
  await Promise.all([...queues.values()].map((item) => item.close()));
  await connection?.quit();
}
