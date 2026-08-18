import { loadConfig } from "@publisher/config";
import { prisma } from "@publisher/database";
import { createApp } from "./app.js";
import { logger } from "./logger.js";
import { closeQueues } from "./queues.js";

const config = loadConfig();
const app = createApp();

const server = app.listen(config.API_PORT, () => {
  logger.info({ port: config.API_PORT }, "API listening");
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, "Shutting down API");
  server.close();
  await closeQueues();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
