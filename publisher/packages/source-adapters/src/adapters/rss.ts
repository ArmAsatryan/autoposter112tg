import Parser from "rss-parser";
import type { RawContent, SourceRecord, ValidationResult } from "@publisher/shared";
import { fetchDocument, looksLikeFeed, resolveUrl } from "../http.js";
import { defaultNormalize, isHttpUrl } from "../normalize.js";
import type { SourceAdapter } from "../types.js";

const parser = new Parser({
  timeout: 15_000,
  headers: { "user-agent": "TelegramAutoPublisher/0.1" },
});

export class RssAdapter implements SourceAdapter {
  readonly type = "RSS" as const;

  canHandle(source: Pick<SourceRecord, "type">): boolean {
    return source.type === "RSS";
  }

  async validate(source: Pick<SourceRecord, "type" | "url" | "name">): Promise<ValidationResult> {
    if (!isHttpUrl(source.url)) {
      return { ok: false, type: "RSS", message: "Enter a valid RSS or Atom URL" };
    }

    try {
      const feed = await parseFeed(source.url);
      const latest = feed.items[0];
      return {
        ok: true,
        type: "RSS",
        name: source.name || feed.title || "RSS Feed",
        lastPublishedTitle: latest?.title,
        imageSupport: Boolean(extractImages(latest, source.url).length),
      };
    } catch (error) {
      return {
        ok: false,
        type: "RSS",
        message: error instanceof Error ? error.message : "Unable to parse RSS feed",
      };
    }
  }

  async fetch(source: SourceRecord): Promise<RawContent[]> {
    const feed = await parseFeed(source.url);
    return feed.items
      .map((item) => toRawContent(item, source.url))
      .filter((item): item is RawContent => item !== undefined)
      .slice(0, 25);
  }

  normalize = defaultNormalize;
}

export async function parseFeed(url: string): Promise<Parser.Output<Parser.Item>> {
  const document = await fetchDocument(url);
  if (!looksLikeFeed(document.contentType, document.body) && !document.body.includes("<item") && !document.body.includes("<entry")) {
    throw new Error("URL did not return an RSS or Atom feed");
  }
  return parser.parseString(document.body);
}

export function toRawContent(item: Parser.Item, feedUrl: string): RawContent | undefined {
  const url = item.link ? resolveUrl(feedUrl, item.link) : undefined;
  if (!url) {
    return undefined;
  }

  const title = item.title?.trim();
  const text = (item.contentSnippet ?? item.content ?? item.summary ?? title ?? "").toString();
  const publishedAt = item.isoDate ? new Date(item.isoDate) : item.pubDate ? new Date(item.pubDate) : undefined;

  return {
    externalId: item.guid || item.id || url,
    title,
    text,
    html: item.content,
    url,
    imageUrls: extractImages(item, feedUrl),
    author: item.creator ?? (typeof item.author === "string" ? item.author : undefined),
    publishedAt: publishedAt && !Number.isNaN(publishedAt.getTime()) ? publishedAt : undefined,
  };
}

function extractImages(item: Parser.Item | undefined, feedUrl: string): string[] {
  if (!item) {
    return [];
  }

  const images: string[] = [];
  const enclosure = item.enclosure?.url;
  if (enclosure && isProbablyImage(enclosure)) {
    images.push(resolveUrl(feedUrl, enclosure));
  }

  const media = (item as { "media:content"?: { $?: { url?: string } } })["media:content"]?.$?.url;
  if (media) {
    images.push(resolveUrl(feedUrl, media));
  }

  const html = item.content ?? item.summary ?? "";
  for (const match of html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)) {
    const src = match[1];
    if (src) {
      images.push(resolveUrl(feedUrl, src));
    }
  }

  return [...new Set(images)];
}

function isProbablyImage(url: string): boolean {
  return /\.(jpe?g|png|webp|gif)(\?|$)/i.test(url) || url.includes("image");
}
