import { Queue, Worker, type JobsOptions, type Processor } from "bullmq";
import { Redis } from "ioredis";
import { JOB_NAMES, type ContentProcessJobData, type SourceFetchJobData, type TelegramPublishJobData } from "@publisher/shared";

export function createRedis(url: string): Redis {
  return new Redis(url, { maxRetriesPerRequest: null });
}

const defaultJobOptions: JobsOptions = {
  attempts: 5,
  backoff: { type: "exponential", delay: 10_000 },
  removeOnComplete: { count: 200 },
  removeOnFail: { count: 500 },
};

export function createQueues(connection: Redis) {
  return {
    sourceFetch: new Queue<SourceFetchJobData>(JOB_NAMES.sourceFetch, { connection, defaultJobOptions }),
    contentProcess: new Queue<ContentProcessJobData>(JOB_NAMES.contentProcess, { connection, defaultJobOptions }),
    telegramPublish: new Queue<TelegramPublishJobData>(JOB_NAMES.telegramPublish, { connection, defaultJobOptions }),
  };
}

export function createWorker<T>(
  name: string,
  connection: Redis,
  processor: Processor<T>,
  concurrency = 5,
): Worker<T> {
  return new Worker<T>(name, processor, { connection, concurrency });
}
