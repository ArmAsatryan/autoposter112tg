import * as cheerio from "cheerio";
import type { RawContent, SourceRecord, ValidationResult } from "@publisher/shared";
import { fetchDocument, looksLikeFeed, resolveUrl, stripHtml } from "../http.js";
import { defaultNormalize, isHttpUrl } from "../normalize.js";
import { parseFeed, toRawContent } from "./rss.js";
import type { SourceAdapter } from "../types.js";

export class WebsiteAdapter implements SourceAdapter {
  readonly type = "WEBSITE" as const;

  canHandle(source: Pick<SourceRecord, "type">): boolean {
    return source.type === "WEBSITE";
  }

  async validate(source: Pick<SourceRecord, "type" | "url" | "name">): Promise<ValidationResult> {
    if (!isHttpUrl(source.url)) {
      return { ok: false, type: "WEBSITE", message: "Enter a valid website URL" };
    }

    try {
      const items = await this.fetch({
        id: "validate",
        channelId: "validate",
        type: "WEBSITE",
        name: source.name || "Website",
        url: source.url,
        isActive: true,
        fetchIntervalMinutes: 15,
      });
      const latest = items[0];
      return {
        ok: true,
        type: "WEBSITE",
        name: source.name || latest?.title || new URL(source.url).hostname,
        lastPublishedTitle: latest?.title,
        imageSupport: Boolean(latest?.imageUrls?.length),
      };
    } catch (error) {
      return {
        ok: false,
        type: "WEBSITE",
        message: error instanceof Error ? error.message : "Unable to fetch website",
      };
    }
  }

  async fetch(source: SourceRecord): Promise<RawContent[]> {
    const document = await fetchDocument(source.url);
    if (looksLikeFeed(document.contentType, document.body)) {
      const feed = await parseFeed(source.url);
      return feed.items
        .map((item) => toRawContent(item, source.url))
        .filter((item): item is RawContent => item !== undefined)
        .slice(0, 20);
    }

    const $ = cheerio.load(document.body);
    const feedHref =
      $('link[rel="alternate"][type*="rss"]').attr("href") ??
      $('link[rel="alternate"][type*="atom"]').attr("href") ??
      $('link[rel="alternate"][type*="xml"]').attr("href");

    if (feedHref) {
      try {
        const feedUrl = resolveUrl(document.url, feedHref);
        const feed = await parseFeed(feedUrl);
        const items = feed.items
          .map((item) => toRawContent(item, feedUrl))
          .filter((item): item is RawContent => item !== undefined);
        if (items.length > 0) {
          return items.slice(0, 20);
        }
      } catch {
        // Fall through to HTML parsing when autodiscovery fails.
      }
    }

    const listing = extractListing($, document.url);
    if (listing.length > 1) {
      return listing.slice(0, 15);
    }

    return [extractPage($, document.url)];
  }

  normalize = defaultNormalize;
}

function extractPage($: cheerio.CheerioAPI, pageUrl: string): RawContent {
  const title =
    $('meta[property="og:title"]').attr("content") ??
    $("title").first().text() ??
    $("h1").first().text();
  const description =
    $('meta[property="og:description"]').attr("content") ??
    $('meta[name="description"]').attr("content") ??
    $("article p").first().text() ??
    $("p").first().text();
  const image =
    $('meta[property="og:image"]').attr("content") ??
    $("article img").first().attr("src") ??
    $("img").first().attr("src");

  const jsonLd = extractJsonLd($);
  const publishedAt = jsonLd?.datePublished ? new Date(jsonLd.datePublished) : undefined;

  return {
    externalId: pageUrl,
    title: stripHtml(title ?? pageUrl),
    text: stripHtml(description ?? title ?? pageUrl),
    url: pageUrl,
    imageUrls: image ? [resolveUrl(pageUrl, image)] : [],
    author: jsonLd?.author,
    publishedAt: publishedAt && !Number.isNaN(publishedAt.getTime()) ? publishedAt : undefined,
  };
}

function extractListing($: cheerio.CheerioAPI, pageUrl: string): RawContent[] {
  const items: RawContent[] = [];
  const seen = new Set<string>();

  $("article, .post, .news-item, .blog-post").each((_, element) => {
    const node = $(element);
    const href = node.find("a[href]").first().attr("href");
    if (!href) {
      return;
    }
    const url = resolveUrl(pageUrl, href);
    if (seen.has(url) || url === pageUrl) {
      return;
    }
    seen.add(url);
    const title = stripHtml(node.find("h1, h2, h3, a").first().text() || url);
    const image = node.find("img").first().attr("src");
    items.push({
      externalId: url,
      title,
      text: stripHtml(node.find("p").first().text() || title),
      url,
      imageUrls: image ? [resolveUrl(pageUrl, image)] : [],
    });
  });

  return uniqueByUrl(items);
}

function extractJsonLd($: cheerio.CheerioAPI): { datePublished?: string; author?: string } | undefined {
  const raw = $('script[type="application/ld+json"]').first().text();
  if (!raw) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(raw) as {
      datePublished?: string;
      author?: { name?: string } | string;
    };
    const author = typeof parsed.author === "string" ? parsed.author : parsed.author?.name;
    return { datePublished: parsed.datePublished, author };
  } catch {
    return undefined;
  }
}

function uniqueByUrl(items: RawContent[]): RawContent[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.url)) {
      return false;
    }
    seen.add(item.url);
    return isHttpUrl(item.url);
  });
}
