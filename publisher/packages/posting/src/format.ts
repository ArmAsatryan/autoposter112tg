import type {
  ChannelSettingsRecord,
  FormattedTelegramPost,
  ImageStrategy,
  MediaItem,
  NormalizedContent,
} from "@publisher/shared";
import { escapeHtml, escapeMarkdownV2, truncate } from "@publisher/telegram";

const TELEGRAM_TEXT_LIMIT = 4096;
const TELEGRAM_CAPTION_LIMIT = 1024;
const TELEGRAM_ALBUM_LIMIT = 10;

export function formatTelegramPost(
  content: NormalizedContent,
  settings: ChannelSettingsRecord,
): FormattedTelegramPost {
  const parseMode = settings.defaultPostFormat === "MARKDOWN_V2" ? "MarkdownV2" : "HTML";
  const escape = parseMode === "HTML" ? escapeHtml : escapeMarkdownV2;
  const maxLength = Math.min(Math.max(settings.maxPostLength, 120), TELEGRAM_TEXT_LIMIT);
  const mediaItems = selectMediaItems(content, settings);
  const imageUrls = mediaItems.filter((item) => item.kind === "photo").map((item) => item.url);

  const lines: string[] = [];
  if (settings.includeTitle && content.title) {
    lines.push(parseMode === "HTML" ? `<b>${escape(content.title)}</b>` : `*${escape(content.title)}*`);
    lines.push("");
  }

  if (settings.includeSummary) {
    const bodyBudget = Math.max(80, maxLength - 180);
    lines.push(escape(truncate(content.text, bodyBudget)));
    lines.push("");
  }

  if (settings.includeSourceLink && content.url) {
    if (parseMode === "HTML") {
      lines.push(`<a href="${escape(content.url)}">Read more</a>`);
    } else {
      lines.push(`[Read more](${escape(content.url)})`);
    }
    lines.push("");
  }

  if (settings.hashtags.length > 0) {
    lines.push(settings.hashtags.map((tag) => formatHashtag(tag, escape)).join(" "));
    lines.push("");
  }

  if (settings.customFooter?.trim()) {
    lines.push(escape(settings.customFooter.trim()));
  }

  const text = truncate(lines.join("\n").trim(), Math.min(maxLength, TELEGRAM_TEXT_LIMIT));
  const caption = truncate(text, TELEGRAM_CAPTION_LIMIT);

  return { text, caption, parseMode, imageUrls, mediaItems };
}

export function contentFromStoredPost(post: {
  externalId: string;
  sourceId: string;
  title?: string | null;
  content: string;
  originalUrl: string;
  imageUrls: string[];
  author?: string | null;
  sourcePublishedAt?: Date | null;
  metadata?: unknown;
}): NormalizedContent {
  return {
    externalId: post.externalId,
    sourceId: post.sourceId,
    title: post.title ?? undefined,
    text: post.content,
    url: post.originalUrl,
    imageUrls: post.imageUrls,
    author: post.author ?? undefined,
    publishedAt: post.sourcePublishedAt ?? undefined,
    metadata: isRecord(post.metadata) ? post.metadata : undefined,
    mediaItems: parseStoredMediaItems(post.metadata, post.imageUrls),
  };
}

export function parseStoredMediaItems(metadata: unknown, imageUrls: string[]): MediaItem[] {
  const record = isRecord(metadata) ? metadata : {};
  const raw = Array.isArray(record.mediaItems) ? record.mediaItems : [];
  const items = raw
    .map((item) => parseMediaItem(item))
    .filter((item): item is MediaItem => item !== undefined);
  if (items.length > 0) {
    return items;
  }
  return imageUrls.map((url) => ({ kind: "photo" as const, url }));
}

export function selectMediaItems(content: NormalizedContent, settings: ChannelSettingsRecord): MediaItem[] {
  const explicit = (content.mediaItems ?? []).filter(isUsableMediaItem);
  const allowPhotos = settings.includeImages && settings.imageStrategy !== "NO_IMAGE";

  if (explicit.length > 0) {
    const items = allowPhotos ? explicit : explicit.filter((item) => item.kind === "video");
    return items.slice(0, TELEGRAM_ALBUM_LIMIT);
  }

  return selectImages(content.imageUrls, settings).map((url) => ({ kind: "photo" as const, url }));
}

export function selectImages(imageUrls: string[], settings: ChannelSettingsRecord): string[] {
  if (!settings.includeImages || settings.imageStrategy === "NO_IMAGE") {
    return [];
  }

  const usable = imageUrls.filter(isUsableImageUrl);
  if (usable.length === 0) {
    return [];
  }

  switch (settings.imageStrategy as ImageStrategy) {
    case "ALL_IMAGES":
      return usable.slice(0, 10);
    case "BEST_IMAGE":
      return [pickBestImage(usable)];
    case "FIRST_IMAGE":
    default:
      return usable.slice(0, 1);
  }
}

export function isUsableImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.toLowerCase();
    if (path.endsWith(".svg") || path.includes("logo") || path.includes("sprite") || path.includes("icon")) {
      return false;
    }
    if (/\.(jpe?g|png|webp|gif)$/i.test(path)) {
      return true;
    }
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function pickBestImage(urls: string[]): string {
  const ranked = [...urls].sort((left, right) => scoreImage(right) - scoreImage(left));
  return ranked[0] ?? urls[0]!;
}

function scoreImage(url: string): number {
  const lower = url.toLowerCase();
  let score = 0;
  if (lower.includes("og") || lower.includes("hero") || lower.includes("featured")) score += 5;
  if (/\.jpe?g($|\?)/.test(lower)) score += 2;
  if (lower.includes("thumb") || lower.includes("small")) score -= 3;
  return score;
}

function formatHashtag(tag: string, escape: (value: string) => string): string {
  const clean = tag.replace(/^#/, "").replace(/\s+/g, "");
  return `#${escape(clean)}`;
}

function isUsableMediaItem(item: MediaItem): boolean {
  if (item.kind === "video") {
    return isUsableVideoUrl(item.url) || Boolean(item.dashVideoUrl && isUsableVideoUrl(item.dashVideoUrl));
  }
  return isUsableImageUrl(item.url);
}

export function isUsableVideoUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function parseMediaItem(value: unknown): MediaItem | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  const url = typeof record.url === "string" ? record.url.trim() : "";
  const dashVideoUrl = optionalUrl(record.dashVideoUrl);
  if (!url && !dashVideoUrl) {
    return undefined;
  }
  if (record.kind !== "video" && record.kind !== "photo") {
    return undefined;
  }
  return {
    kind: record.kind,
    url: url || dashVideoUrl || "",
    width: optionalNumber(record.width),
    height: optionalNumber(record.height),
    duration: optionalNumber(record.duration),
    thumbnailUrl: optionalUrl(record.thumbnailUrl),
    dashVideoUrl,
    dashAudioUrl: optionalUrl(record.dashAudioUrl),
  };
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function optionalUrl(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
