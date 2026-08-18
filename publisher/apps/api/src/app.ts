import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import pinoHttp from "pino-http";
import { loadConfig } from "@publisher/config";
import { logger } from "./logger.js";
import { errorHandler } from "./middleware/error.js";
import { originGuard } from "./middleware/origin.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { channelsRouter } from "./modules/channels/channels.routes.js";
import { channelSourcesRouter, sourcesRouter } from "./modules/sources/sources.routes.js";
import { postsRouter } from "./modules/posts/posts.routes.js";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes.js";
import { queueRouter } from "./modules/queue/queue.routes.js";
import { telegramRouter } from "./modules/telegram/telegram.routes.js";

export function createApp() {
  const config = loadConfig();
  const app = express();

  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    cors({
      origin: config.APP_URL,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.use(originGuard);
  app.use(
    pinoHttp({
      logger,
      autoLogging: {
        ignore: (req) => req.url === "/health",
      },
    }),
  );

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
  });
  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.get("/health", (_req, res) => {
    res.json({ data: { ok: true } });
  });

  app.use("/api/auth", authLimiter, authRouter);
  app.use("/api", apiLimiter);
  app.use("/api/channels", channelsRouter);
  app.use("/api/channels/:id/sources", channelSourcesRouter);
  app.use("/api/sources", sourcesRouter);
  app.use("/api/posts", postsRouter);
  app.use("/api/dashboard", dashboardRouter);
  app.use("/api/queue", queueRouter);
  app.use("/api/telegram", telegramRouter);

  app.use(errorHandler);
  return app;
}
