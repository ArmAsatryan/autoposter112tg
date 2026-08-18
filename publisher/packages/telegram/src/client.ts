import { AppError } from "@publisher/shared";

type TelegramResponse<T> = {
  ok: boolean;
  description?: string;
  error_code?: number;
  parameters?: { retry_after?: number };
  result?: T;
};

export type TelegramUser = {
  id: number;
  is_bot: boolean;
  first_name: string;
  username?: string;
};

export type TelegramChat = {
  id: number;
  type: string;
  title?: string;
  username?: string;
  description?: string;
};

export type TelegramChatMember = {
  status: string;
  can_post_messages?: boolean;
};

export type TelegramMessage = {
  message_id: number;
  chat: { id: number };
};

export type TelegramMediaFile = {
  kind: "photo" | "video";
  bytes: Buffer;
  filename: string;
  contentType: string;
  width?: number;
  height?: number;
  duration?: number;
  thumbnail?: TelegramPhoto;
};

export type TelegramPhoto = {
  bytes: Buffer;
  filename: string;
  contentType: string;
};

export class TelegramClient {
  constructor(private readonly token: string) {
    if (!token) {
      throw new AppError({
        code: "TELEGRAM_SEND_FAILED",
        message: "TELEGRAM_BOT_TOKEN is not configured",
        status: 500,
      });
    }
  }

  private api(method: string): string {
    return `https://api.telegram.org/bot${this.token}/${method}`;
  }

  async getMe(): Promise<TelegramUser> {
    return this.call<TelegramUser>("getMe");
  }

  async getChat(chatId: string): Promise<TelegramChat> {
    return this.call<TelegramChat>("getChat", { chat_id: chatId });
  }

  async getChatMember(chatId: string, userId: number): Promise<TelegramChatMember> {
    return this.call<TelegramChatMember>("getChatMember", {
      chat_id: chatId,
      user_id: userId,
    });
  }

  async verifyBotCanPost(chatId: string): Promise<{
    chat: TelegramChat;
    bot: TelegramUser;
    status: string;
  }> {
    const bot = await this.getMe();
    const chat = await this.getChat(chatId);
    const member = await this.getChatMember(String(chat.id), bot.id);
    const status = member.status;
    const canPost =
      status === "creator" ||
      status === "administrator" ||
      member.can_post_messages === true;

    if (!canPost) {
      throw new AppError({
        code: "TELEGRAM_PERMISSION_ERROR",
        message: `Bot @${bot.username ?? bot.id} must be a channel administrator with permission to post messages. Current status: ${status}.`,
        status: 400,
        retryable: false,
      });
    }

    return { chat, bot, status };
  }

  async sendMessage(options: {
    chatId: string;
    text: string;
    parseMode: "HTML" | "MarkdownV2";
    disableWebPagePreview?: boolean;
  }): Promise<TelegramMessage> {
    return this.call<TelegramMessage>("sendMessage", {
      chat_id: options.chatId,
      text: options.text,
      parse_mode: options.parseMode,
      disable_web_page_preview: options.disableWebPagePreview ?? false,
    });
  }

  async sendPhoto(options: {
    chatId: string;
    caption: string;
    parseMode: "HTML" | "MarkdownV2";
    photo: TelegramPhoto;
  }): Promise<TelegramMessage> {
    const form = new FormData();
    form.set("chat_id", options.chatId);
    form.set("caption", options.caption);
    form.set("parse_mode", options.parseMode);
    form.set(
      "photo",
      new Blob([new Uint8Array(options.photo.bytes)], { type: options.photo.contentType }),
      options.photo.filename,
    );
    return this.callForm<TelegramMessage>("sendPhoto", form);
  }

  async sendVideo(options: {
    chatId: string;
    caption: string;
    parseMode: "HTML" | "MarkdownV2";
    video: TelegramMediaFile;
  }): Promise<TelegramMessage> {
    const form = new FormData();
    form.set("chat_id", options.chatId);
    form.set("caption", options.caption);
    form.set("parse_mode", options.parseMode);
    form.set("supports_streaming", "true");
    if (options.video.width) form.set("width", String(options.video.width));
    if (options.video.height) form.set("height", String(options.video.height));
    if (options.video.duration) form.set("duration", String(options.video.duration));
    if (options.video.thumbnail) {
      form.set(
        "thumbnail",
        new Blob([new Uint8Array(options.video.thumbnail.bytes)], { type: options.video.thumbnail.contentType }),
        "thumb.jpg",
      );
    }
    form.set(
      "video",
      new Blob([new Uint8Array(options.video.bytes)], { type: options.video.contentType }),
      options.video.filename,
    );
    return this.callForm<TelegramMessage>("sendVideo", form);
  }

  async sendMediaGroup(options: {
    chatId: string;
    caption: string;
    parseMode: "HTML" | "MarkdownV2";
    media: TelegramMediaFile[];
  }): Promise<TelegramMessage[]> {
    const media = options.media.map((file, index) => ({
      type: file.kind,
      media: `attach://file_${index}`,
      caption: index === 0 ? options.caption : undefined,
      parse_mode: index === 0 ? options.parseMode : undefined,
      supports_streaming: file.kind === "video" ? true : undefined,
      width: file.kind === "video" ? file.width : undefined,
      height: file.kind === "video" ? file.height : undefined,
      duration: file.kind === "video" ? file.duration : undefined,
      thumbnail: file.kind === "video" && file.thumbnail ? `attach://thumb_${index}` : undefined,
    }));

    const form = new FormData();
    form.set("chat_id", options.chatId);
    form.set("media", JSON.stringify(media));
    options.media.forEach((file, index) => {
      form.set(
        `file_${index}`,
        new Blob([new Uint8Array(file.bytes)], { type: file.contentType }),
        file.filename,
      );
      if (file.kind === "video" && file.thumbnail) {
        form.set(
          `thumb_${index}`,
          new Blob([new Uint8Array(file.thumbnail.bytes)], { type: file.thumbnail.contentType }),
          "thumb.jpg",
        );
      }
    });
    return this.callForm<TelegramMessage[]>("sendMediaGroup", form);
  }

  private async call<T>(method: string, body?: Record<string, unknown>): Promise<T> {
    const response = await fetch(this.api(method), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body ?? {}),
      signal: AbortSignal.timeout(20_000),
    });
    return this.parse<T>(response);
  }

  private async callForm<T>(method: string, form: FormData): Promise<T> {
    const response = await fetch(this.api(method), {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(180_000),
    });
    return this.parse<T>(response);
  }

  private async parse<T>(response: Response): Promise<T> {
    const payload = (await response.json()) as TelegramResponse<T>;
    if (!response.ok || !payload.ok || payload.result === undefined) {
      throw classifyTelegramError(payload.description ?? `Telegram API failed (${response.status})`, {
        errorCode: payload.error_code,
        retryAfter: payload.parameters?.retry_after,
      });
    }
    return payload.result;
  }
}

export function classifyTelegramError(
  description: string,
  extra?: { errorCode?: number; retryAfter?: number },
): AppError {
  const lower = description.toLowerCase();
  if (extra?.retryAfter || extra?.errorCode === 429 || lower.includes("too many requests")) {
    return new AppError({
      code: "TELEGRAM_RATE_LIMIT",
      message: description,
      status: 429,
      retryable: true,
      details: { retryAfter: extra?.retryAfter },
    });
  }

  if (
    extra?.errorCode === 403 ||
    lower.includes("not enough rights") ||
    lower.includes("chat not found") ||
    lower.includes("bot was kicked") ||
    lower.includes("bot is not a member") ||
    lower.includes("need administrator") ||
    lower.includes("forbidden")
  ) {
    return new AppError({
      code: "TELEGRAM_PERMISSION_ERROR",
      message: description,
      status: 403,
      retryable: false,
    });
  }

  const retryable = extra?.errorCode === 500 || extra?.errorCode === 502 || extra?.errorCode === 504;
  return new AppError({
    code: "TELEGRAM_SEND_FAILED",
    message: description,
    status: extra?.errorCode && extra.errorCode >= 500 ? 502 : 400,
    retryable,
  });
}
