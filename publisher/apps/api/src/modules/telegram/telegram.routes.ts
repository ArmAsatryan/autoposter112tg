import { Router } from "express";
import { loadConfig } from "@publisher/config";
import { TelegramClient } from "@publisher/telegram";
import { requireAuth } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { AppError } from "@publisher/shared";

export const telegramRouter = Router();
telegramRouter.use(requireAuth);

telegramRouter.get(
  "/bot",
  asyncHandler(async (_req, res) => {
    const config = loadConfig();
    if (!config.TELEGRAM_BOT_TOKEN) {
      throw new AppError({
        code: "TELEGRAM_SEND_FAILED",
        message: "TELEGRAM_BOT_TOKEN is not configured",
        status: 500,
      });
    }
    const client = new TelegramClient(config.TELEGRAM_BOT_TOKEN);
    const bot = await client.getMe();
    res.json({
      data: {
        id: bot.id,
        username: bot.username,
        firstName: bot.first_name,
        mention: bot.username ? `@${bot.username}` : bot.first_name,
      },
    });
  }),
);
