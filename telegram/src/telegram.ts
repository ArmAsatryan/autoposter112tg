import type { TelegramPhoto } from "./image.js";

type TelegramResponse<T = unknown> = {
  ok: boolean;
  description?: string;
  result?: T;
};

type TelegramUser = {
  id: number;
  username?: string;
};

type TelegramChatMember = {
  status: string;
};

export async function assertBotCanPost(token: string, chatId: string): Promise<void> {
  const api = `https://api.telegram.org/bot${token}`;
  const me = await getJson<TelegramUser>(`${api}/getMe`);
  if (!me) {
    throw new Error("Telegram getMe returned no bot profile.");
  }

  const member = await getJson<TelegramChatMember>(`${api}/getChatMember`, {
    chat_id: chatId,
    user_id: me.id,
  });

  const status = member?.status ?? "";
  if (status !== "administrator" && status !== "creator") {
    throw new Error(
      `Bot @${me.username ?? me.id} must be a channel admin with Post messages. Current status: ${status || "unknown"}.`,
    );
  }
}

export async function sendTelegramPost(options: {
  token: string;
  chatId: string;
  text: string;
  caption: string;
  photo?: TelegramPhoto;
}): Promise<void> {
  await withRetry(async () => {
    const api = `https://api.telegram.org/bot${options.token}`;

    if (options.photo) {
      const form = new FormData();
      form.set("chat_id", options.chatId);
      form.set("caption", options.caption);
      form.set("parse_mode", "HTML");
      form.set(
        "photo",
        new Blob([new Uint8Array(options.photo.bytes)], { type: options.photo.contentType }),
        options.photo.filename,
      );
      await callApi(`${api}/sendPhoto`, form);
      return;
    }

    await callApi(
      `${api}/sendMessage`,
      JSON.stringify({
        chat_id: options.chatId,
        text: options.text,
        parse_mode: "HTML",
        disable_web_page_preview: false,
      }),
      { "content-type": "application/json" },
    );
  });
}

async function getJson<T>(url: string, body?: Record<string, unknown>): Promise<T | undefined> {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const payload = (await response.json()) as TelegramResponse<T>;
  if (!response.ok || !payload.ok) {
    throw new Error(payload.description ?? `Telegram API failed with ${response.status}`);
  }
  return payload.result;
}

async function callApi(
  url: string,
  body: FormData | string,
  headers?: Record<string, string>,
): Promise<void> {
  const response = await fetch(url, {
    method: "POST",
    headers,
    body,
    signal: AbortSignal.timeout(60_000),
  });

  const payload = (await response.json()) as TelegramResponse;
  if (!response.ok || !payload.ok) {
    throw new Error(payload.description ?? `Telegram API failed with ${response.status}`);
  }
}

async function withRetry(action: () => Promise<void>, attempts = 3): Promise<void> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await action();
      return;
    } catch (error) {
      lastError = error;
      if (attempt === attempts) {
        break;
      }
      const delayMs = attempt * 2_000;
      console.warn(`Telegram send failed (attempt ${attempt}/${attempts}), retrying in ${delayMs}ms.`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw lastError;
}
