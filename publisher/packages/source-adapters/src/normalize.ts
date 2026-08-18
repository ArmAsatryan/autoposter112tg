import type { MediaItem, NormalizedContent, RawContent, SourceRecord } from "@publisher/shared";
import { stripHtml } from "./http.js";

export async function defaultNormalize(
  source: SourceRecord,
  content: RawContent,
): Promise<NormalizedContent> {
  const text = (content.text ?? stripHtml(content.html ?? "")).trim();
  const title = content.title?.trim();
  const url = content.url.trim();
  const imageUrls = unique(
    (content.imageUrls ?? []).map((image) => image.trim()).filter((image) => isHttpUrl(image)),
  );
  const mediaItems = uniqueMedia(
    (content.mediaItems ?? [])
      .map((item) => ({
        ...item,
        url: item.url.trim(),
        thumbnailUrl: item.thumbnailUrl?.trim() || undefined,
        dashVideoUrl: item.dashVideoUrl?.trim() || undefined,
        dashAudioUrl: item.dashAudioUrl?.trim() || undefined,
      }))
      .filter((item) => isHttpUrl(item.url) || (item.dashVideoUrl ? isHttpUrl(item.dashVideoUrl) : false)),
  );

  return {
    externalId: content.externalId.trim() || url,
    sourceId: source.id,
    title: title || undefined,
    text: text || title || url,
    url,
    imageUrls,
    mediaItems: mediaItems.length > 0 ? mediaItems : undefined,
    author: content.author?.trim() || undefined,
    publishedAt: content.publishedAt,
    metadata: content.metadata,
  };
}

function uniqueMedia(items: MediaItem[]): MediaItem[] {
  const seen = new Set<string>();
  const result: MediaItem[] = [];
  for (const item of items) {
    const key = `${item.kind}:${item.url}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

export function unique(values: string[]): string[] {
  return [...new Set(values)];
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function isFeedUrl(url: string): boolean {
  const lower = url.toLowerCase();
  if (lower.includes("rsshub") || lower.includes("hnrss") || lower.includes("rss.app")) {
    return true;
  }
  try {
    const path = new URL(url).pathname.toLowerCase();
    return (
      path.endsWith(".xml") ||
      path.endsWith("/rss") ||
      path.endsWith("/atom") ||
      path.includes("/rss/") ||
      path.includes("/atom/") ||
      path.includes("/feed")
    );
  } catch {
    return false;
  }
}
