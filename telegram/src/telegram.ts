import type { TelegramPhoto } from "./image.js";

type TelegramResponse = {
  ok: boolean;
  description?: string;
};

export async function sendTelegramPost(options: {
  token: string;
  chatId: string;
  text: string;
  caption: string;
  photo?: TelegramPhoto;
}): Promise<void> {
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
