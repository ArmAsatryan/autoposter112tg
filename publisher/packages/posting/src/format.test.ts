import { describe, expect, it } from "vitest";
import { canonicalizeUrl, hashContent, textSimilarity } from "./hash.js";
import { formatTelegramPost, selectImages } from "./format.js";
import { backoffMs, shouldRetry } from "./retry.js";
import type { ChannelSettingsRecord, NormalizedContent } from "@publisher/shared";

const content: NormalizedContent = {
  externalId: "abc",
  sourceId: "source-1",
  title: "OpenAI announces a new model",
  text: "OpenAI has announced a new model with improved reasoning.",
  url: "https://example.com/news/article-123?utm_source=twitter",
  imageUrls: ["https://example.com/hero.jpg", "https://example.com/logo.svg"],
};

const settings = (overrides: Partial<ChannelSettingsRecord> = {}): ChannelSettingsRecord => ({
  channelId: "channel-a",
  postingEnabled: true,
  postingFrequencyMinutes: 15,
  defaultPostFormat: "HTML",
  maxPostsPerDay: 10,
  duplicateDetectionEnabled: true,
  includeImages: true,
  includeSourceLink: true,
  includeTitle: true,
  includeSummary: true,
  autoPublish: true,
  language: "en",
  timezone: "UTC",
  imageStrategy: "FIRST_IMAGE",
  customFooter: "Posted automatically",
  hashtags: ["AI", "Technology"],
  maxPostLength: 900,
  ...overrides,
});

describe("duplicate detection keys", () => {
  it("canonicalizes tracking parameters so the same article hashes identically", () => {
    const left = hashContent({ url: content.url, title: content.title, text: content.text });
    const right = hashContent({
      url: "https://example.com/news/article-123",
      title: content.title,
      text: content.text,
    });
    expect(left).toBe(right);
    expect(canonicalizeUrl(content.url)).toBe("https://example.com/news/article-123");
  });

  it("detects near-duplicate text", () => {
    expect(
      textSimilarity(
        "OpenAI has announced a new model with improved reasoning",
        "OpenAI has announced a new model with improved reasoning today",
      ),
    ).toBeGreaterThan(0.8);
  });
});

describe("post formatting", () => {
  it("builds a Telegram HTML post with title, summary, link and hashtags", () => {
    const formatted = formatTelegramPost(content, settings());
    expect(formatted.parseMode).toBe("HTML");
    expect(formatted.text).toContain("<b>OpenAI announces a new model</b>");
    expect(formatted.text).toContain("Read more");
    expect(formatted.text).toContain("#AI");
    expect(formatted.text).toContain("Posted automatically");
    expect(formatted.text).not.toContain("<script>");
  });

  it("escapes HTML from untrusted titles", () => {
    const formatted = formatTelegramPost(
      { ...content, title: "<script>alert(1)</script>" },
      settings(),
    );
    expect(formatted.text).toContain("&lt;script&gt;");
    expect(formatted.text).not.toContain("<script>alert");
  });

  it("respects channel image strategy independently", () => {
    expect(selectImages(content.imageUrls, settings({ imageStrategy: "NO_IMAGE" }))).toEqual([]);
    expect(selectImages(content.imageUrls, settings({ includeImages: false }))).toEqual([]);
    expect(selectImages(content.imageUrls, settings({ imageStrategy: "FIRST_IMAGE" }))).toEqual([
      "https://example.com/hero.jpg",
    ]);
  });

  it("sends every carousel slide even when the channel uses FIRST_IMAGE", () => {
    const formatted = formatTelegramPost(
      {
        ...content,
        mediaItems: [
          { kind: "photo", url: "https://cdn.example/1.jpg" },
          { kind: "photo", url: "https://cdn.example/2.jpg" },
          { kind: "photo", url: "https://cdn.example/3.jpg" },
        ],
      },
      settings({ imageStrategy: "FIRST_IMAGE" }),
    );
    expect(formatted.mediaItems.map((item) => item.url)).toEqual([
      "https://cdn.example/1.jpg",
      "https://cdn.example/2.jpg",
      "https://cdn.example/3.jpg",
    ]);
  });

  it("sends a reel as video instead of the thumbnail", () => {
    const formatted = formatTelegramPost(
      {
        ...content,
        imageUrls: ["https://cdn.example/thumb.jpg"],
        mediaItems: [{ kind: "video", url: "https://cdn.example/reel.mp4" }],
      },
      settings({ imageStrategy: "FIRST_IMAGE" }),
    );
    expect(formatted.mediaItems).toEqual([{ kind: "video", url: "https://cdn.example/reel.mp4" }]);
  });

  it("does not leak channel A settings into channel B formatting", () => {
    const formattedA = formatTelegramPost(content, settings({ hashtags: ["ChannelA"] }));
    const formattedB = formatTelegramPost(
      content,
      settings({ channelId: "channel-b", hashtags: ["ChannelB"], includeTitle: false }),
    );
    expect(formattedA.text).toContain("#ChannelA");
    expect(formattedA.text).not.toContain("#ChannelB");
    expect(formattedB.text).toContain("#ChannelB");
    expect(formattedB.text).not.toContain("OpenAI announces a new model");
  });
});

describe("retry policy", () => {
  it("does not retry permanent Telegram permission errors", () => {
    expect(shouldRetry("TELEGRAM_PERMISSION_ERROR", 1)).toBe(false);
    expect(shouldRetry("TELEGRAM_RATE_LIMIT", 1)).toBe(true);
    expect(shouldRetry("TELEGRAM_SEND_FAILED", 6, 5)).toBe(false);
  });

  it("increases backoff with attempts", () => {
    expect(backoffMs(1, 1000, 10_000)).toBeGreaterThanOrEqual(1000);
    expect(backoffMs(4, 1000, 20_000)).toBeGreaterThan(backoffMs(1, 1000, 20_000) - 500);
  });
});
