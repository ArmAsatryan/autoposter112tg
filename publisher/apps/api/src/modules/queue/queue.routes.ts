import { Router } from "express";
import { JOB_NAMES } from "@publisher/shared";
import { loadConfig } from "@publisher/config";
import { prisma } from "@publisher/database";
import { requireAuth, type AuthRequest } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { contentProcessQueue, sourceFetchQueue, telegramPublishQueue } from "../../queues.js";

export const queueRouter = Router();
queueRouter.use(requireAuth);

queueRouter.get(
  "/",
  asyncHandler<AuthRequest>(async (req, res) => {
    const config = loadConfig();
    const namedQueues = [
      { name: JOB_NAMES.sourceFetch, queue: sourceFetchQueue(config.REDIS_URL) },
      { name: JOB_NAMES.contentProcess, queue: contentProcessQueue(config.REDIS_URL) },
      { name: JOB_NAMES.telegramPublish, queue: telegramPublishQueue(config.REDIS_URL) },
    ];
    const jobs = [];

    for (const { name, queue } of namedQueues) {
      const [waiting, active, delayed, failed] = await Promise.all([
        queue.getJobs(["waiting"], 0, 20),
        queue.getJobs(["active"], 0, 20),
        queue.getJobs(["delayed"], 0, 20),
        queue.getFailed(0, 20),
      ]);
      for (const job of [...waiting, ...active, ...delayed, ...failed]) {
        const data = job.data as { userId?: string; channelId?: string };
        if (data.userId && data.userId !== req.user.id) {
          continue;
        }
        jobs.push({
          id: job.id,
          name,
          state: await job.getState(),
          attemptsMade: job.attemptsMade,
          timestamp: job.timestamp,
          failedReason: job.failedReason,
          data: job.data as Record<string, unknown>,
        });
      }
    }

    const logs = await prisma.jobLog.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    res.json({ data: { jobs: jobs.sort((a, b) => b.timestamp - a.timestamp).slice(0, 50), logs } });
  }),
);
