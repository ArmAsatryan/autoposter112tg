import { describe, expect, it } from "vitest";
import { AppError } from "@publisher/shared";
import { classifyTelegramError } from "./client.js";
import { escapeHtml, escapeMarkdownV2, truncate } from "./escape.js";

describe("escapeHtml", () => {
  it("escapes Telegram HTML special characters", () => {
    expect(escapeHtml(`<b>A & B "C"</b>`)).toBe("&lt;b&gt;A &amp; B &quot;C&quot;&lt;/b&gt;");
  });
});

describe("escapeMarkdownV2", () => {
  it("escapes MarkdownV2 reserved characters", () => {
    expect(escapeMarkdownV2("Hello (world)!")).toBe("Hello \\(world\\)\\!");
  });
});

describe("truncate", () => {
  it("keeps short strings intact", () => {
    expect(truncate("hello", 10)).toBe("hello");
  });

  it("truncates with an ellipsis", () => {
    expect(truncate("abcdefghij", 5)).toBe("abcd…");
  });
});

describe("classifyTelegramError", () => {
  it("marks permission errors as permanent", () => {
    const error = classifyTelegramError("Forbidden: bot was kicked from the channel");
    expect(error).toBeInstanceOf(AppError);
    expect(error.code).toBe("TELEGRAM_PERMISSION_ERROR");
    expect(error.retryable).toBe(false);
  });

  it("marks rate limits as retryable", () => {
    const error = classifyTelegramError("Too Many Requests: retry after 12", {
      errorCode: 429,
      retryAfter: 12,
    });
    expect(error.code).toBe("TELEGRAM_RATE_LIMIT");
    expect(error.retryable).toBe(true);
  });
});
