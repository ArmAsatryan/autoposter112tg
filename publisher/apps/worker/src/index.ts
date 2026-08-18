import { Worker } from "bullmq";
import { loadConfig } from "@publisher/config";
import { prisma } from "@publisher/database";
import { JOB_NAMES } from "@publisher/shared";
import { createRedis, createQueues, createWorker } from "./queues.js";
import { logger } from "./logger.js";
import { handleSourceFetch } from "./jobs/source-fetch.js";
import { handleContentProcess } from "./jobs/content-process.js";
import { handleTelegramPublish } from "./jobs/telegram-publish.js";
import { handleRetryFailed, scheduleDueSources } from "./jobs/scheduler.js";

const config = loadConfig();
const connection = createRedis(config.REDIS_URL);
const queues = createQueues(connection);

const workers: Worker[] = [
  createWorker(JOB_NAMES.sourceFetch, connection, async (job) => {
    await handleSourceFetch(job.data, job.id, queues);
  }),
  createWorker(JOB_NAMES.contentProcess, connection, async (job) => {
    await handleContentProcess(job.data, job.id, queues);
  }),
  createWorker(JOB_NAMES.telegramPublish, connection, async (job) => {
    await handleTelegramPublish(job.data, job.id, queues);
  }, 3),
];

const scheduler = setInterval(() => {
  void scheduleDueSources(queues).catch((error: unknown) => {
    logger.error({ err: error }, "Scheduler source scan failed");
  });
}, 60_000);

const retryTimer = setInterval(() => {
  void handleRetryFailed(queues).catch((error: unknown) => {
    logger.error({ err: error }, "Retry scan failed");
  });
}, 5 * 60_000);

void scheduleDueSources(queues);

logger.info("Worker listening for fetch, process, and publish jobs");

for (const worker of workers) {
  worker.on("failed", (job, error) => {
    logger.error({ jobId: job?.id, name: job?.name, err: error }, "Job failed");
  });
}

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, "Shutting down worker");
  clearInterval(scheduler);
  clearInterval(retryTimer);
  await Promise.all(workers.map((worker) => worker.close()));
  await Promise.all(Object.values(queues).map((queue) => queue.close()));
  await connection.quit();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
