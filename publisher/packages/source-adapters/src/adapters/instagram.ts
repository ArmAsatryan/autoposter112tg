import { AppError } from "@publisher/shared";
import type { MediaItem, RawContent, SourceRecord, ValidationResult } from "@publisher/shared";
import { fetchDocument } from "../http.js";
import { defaultNormalize, isFeedUrl, isHttpUrl } from "../normalize.js";
import { RssAdapter } from "./rss.js";
import type { SourceAdapter } from "../types.js";

const rss = new RssAdapter();
const GRAPH_VERSION = "v21.0";
const INSTAGRAM_WEB_APP_ID = "936619743392459";
const FEED_PAGE_SIZE = 12;
const FEED_MAX_PAGES = 15;
const GRAPH_PAGE_SIZE = 50;
const GRAPH_MAX_PAGES = 10;
const MEDIA_IMAGE = 1;
const MEDIA_VIDEO = 2;
const MEDIA_CAROUSEL = 8;
const RESERVED_PATHS = new Set(["p", "reel", "reels", "stories", "accounts", "explore", "tv", "direct", "legal"]);

export type InstagramGraphMedia = {
  id: string;
  caption?: string;
  media_type?: string;
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  timestamp?: string;
  children?: { data?: Array<{ media_url?: string; media_type?: string; thumbnail_url?: string }> };
};

type InstagramEmbedNode = {
  id?: string;
  shortcode?: string;
  is_video?: boolean;
  display_url?: string;
  video_url?: string;
  __typename?: string;
  taken_at_timestamp?: number;
  edge_media_to_caption?: { edges?: Array<{ node?: { text?: string } }> };
  edge_sidecar_to_children?: {
    edges?: Array<{ node?: InstagramEmbedNode }>;
  };
};

type InstagramEmbedMedia = InstagramEmbedNode;

/**
 * Instagram logged-out profile pages do not include the post grid.
 * Graph API is preferred. Without a token, the public profile feed
 * Instagram's website loads for visitors is used, then the embed page.
 */
export class InstagramAdapter implements SourceAdapter {
  readonly type = "INSTAGRAM" as const;

  canHandle(source: Pick<SourceRecord, "type">): boolean {
    return source.type === "INSTAGRAM";
  }

  async validate(source: Pick<SourceRecord, "type" | "url" | "name" | "config">): Promise<ValidationResult> {
    if (!isHttpUrl(source.url)) {
      return { ok: false, type: "INSTAGRAM", message: "Enter a valid Instagram profile URL" };
    }

    if (canUseRss(source)) {
      const result = await rss.validate({ ...source, type: "RSS" });
      return { ...result, type: "INSTAGRAM", warnings: ["Using an RSS feed as the Instagram source."] };
    }

    const username = extractInstagramUsername(source.url);
    if (!username) {
      return {
        ok: false,
        type: "INSTAGRAM",
        message: "Enter a profile URL such as https://www.instagram.com/cop17armenia/",
      };
    }

    try {
      const items = await fetchInstagramPosts(username, source);
      const latest = items[0];
      if (!latest) {
        return {
          ok: false,
          type: "INSTAGRAM",
          name: source.name || `@${username}`,
          message: instagramCredentialsMessage(username),
        };
      }
      return {
        ok: true,
        type: "INSTAGRAM",
        name: source.name || `@${username}`,
        lastPublishedTitle: latest.title ?? latest.text.slice(0, 80),
        imageSupport: latest.imageUrls.length > 0,
      };
    } catch (error) {
      return {
        ok: false,
        type: "INSTAGRAM",
        name: `@${username}`,
        message: error instanceof Error ? error.message : "Unable to fetch Instagram posts",
      };
    }
  }

  async fetch(source: SourceRecord): Promise<RawContent[]> {
    if (canUseRss(source)) {
      return rss.fetch({ ...source, type: "RSS" });
    }

    const username = extractInstagramUsername(source.url);
    if (!username) {
      throw new AppError({
        code: "SOURCE_INVALID",
        message: "Instagram source URL is not a profile",
        retryable: false,
      });
    }

    const items = await fetchInstagramPosts(username, source);
    if (items.length === 0) {
      throw new AppError({
        code: "SOURCE_FETCH_FAILED",
        message: instagramCredentialsMessage(username),
        retryable: false,
      });
    }
    return items;
  }

  normalize = defaultNormalize;
}

export function extractInstagramUsername(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.endsWith("instagram.com")) {
      return undefined;
    }
    const segment = parsed.pathname.split("/").filter(Boolean)[0];
    if (!segment || RESERVED_PATHS.has(segment.toLowerCase())) {
      return undefined;
    }
    const username = segment.replace(/^@/, "");
    if (!/^[A-Za-z0-9._]+$/.test(username)) {
      return undefined;
    }
    return username.toLowerCase();
  } catch {
    return undefined;
  }
}

export function mediaToRawContent(media: InstagramGraphMedia, username: string): RawContent | undefined {
  const permalink = media.permalink ?? graphPermalink(media);
  const caption = media.caption?.trim() ?? "";
  const mediaItems = graphMediaItems(media);
  const imageUrls = previewImageUrls(mediaItems, media.thumbnail_url);
  const publishedAt = media.timestamp ? new Date(media.timestamp) : undefined;

  return {
    externalId: media.id,
    title: firstCaptionLine(caption) || `@${username}`,
    text: caption || `New Instagram post from @${username}`,
    url: permalink,
    imageUrls,
    mediaItems,
    author: username,
    publishedAt: publishedAt && !Number.isNaN(publishedAt.getTime()) ? publishedAt : undefined,
    metadata: {
      mediaType: media.media_type ?? mediaTypeFromItems(mediaItems),
      username,
      mediaItems,
    },
  };
}

export function parseInstagramEmbed(html: string, username: string): RawContent[] {
  const items = extractEmbedMedia(html);
  return items
    .map((media) => embedMediaToRawContent(media, username))
    .filter((item): item is RawContent => item !== undefined);
}

function embedMediaToRawContent(media: InstagramEmbedMedia, username: string): RawContent | undefined {
  const shortcode = media.shortcode;
  const id = media.id ?? shortcode;
  if (!id) {
    return undefined;
  }

  const caption = media.edge_media_to_caption?.edges?.[0]?.node?.text?.trim() ?? "";
  const mediaItems = embedMediaItems(media);
  const imageUrls = previewImageUrls(mediaItems, media.display_url);
  const publishedAt = media.taken_at_timestamp ? new Date(media.taken_at_timestamp * 1000) : undefined;
  const isVideo = Boolean(media.is_video || media.__typename === "GraphVideo");
  const isSidecar = Boolean(media.__typename === "GraphSidecar" || media.edge_sidecar_to_children?.edges?.length);

  return {
    externalId: String(id),
    title: firstCaptionLine(caption) || `@${username}`,
    text: caption || `New Instagram post from @${username}`,
    url: shortcode
      ? `https://www.instagram.com/${isVideo && !isSidecar ? "reel" : "p"}/${shortcode}/`
      : `https://www.instagram.com/${username}/`,
    imageUrls,
    mediaItems,
    author: username,
    publishedAt: publishedAt && !Number.isNaN(publishedAt.getTime()) ? publishedAt : undefined,
    metadata: {
      mediaType: isSidecar ? "CAROUSEL_ALBUM" : isVideo ? "VIDEO" : "IMAGE",
      username,
      via: "embed",
      mediaItems,
      needsVideoEnrichment: needsVideoEnrichment(media),
    },
  };
}

function extractEmbedMedia(html: string): InstagramEmbedMedia[] {
  const fromProfile = extractGraphqlMedia(html);
  if (fromProfile.length > 0) {
    return fromProfile;
  }
  const fromPost = extractGqlShortcodeMedia(html);
  return fromPost ? [fromPost] : [];
}

function extractGraphqlMedia(html: string): InstagramEmbedMedia[] {
  const parsed = parseEmbeddedJson(html, "graphql_media");
  if (!Array.isArray(parsed)) {
    return [];
  }

  return parsed
    .map((item) => {
      if (item && typeof item === "object" && "shortcode_media" in item) {
        return (item as { shortcode_media: InstagramEmbedMedia }).shortcode_media;
      }
      return item as InstagramEmbedMedia;
    })
    .filter((item) => Boolean(item?.id || item?.shortcode));
}

function extractGqlShortcodeMedia(html: string): InstagramEmbedMedia | undefined {
  const parsed = parseEmbeddedJson(html, "gql_data");
  if (!parsed || typeof parsed !== "object" || !("shortcode_media" in parsed)) {
    return undefined;
  }
  const media = (parsed as { shortcode_media?: InstagramEmbedMedia }).shortcode_media;
  if (!media?.id && !media?.shortcode) {
    return undefined;
  }
  return media;
}

function parseEmbeddedJson(html: string, key: string): unknown {
  const escapedMarker = `\\"${key}\\":`;
  const plainMarker = `"${key}":`;
  const escaped = html.includes(escapedMarker);
  const marker = escaped ? escapedMarker : plainMarker;
  const markerAt = html.indexOf(marker);
  if (markerAt < 0) {
    return undefined;
  }

  const from = markerAt + marker.length;
  const objectStart = indexOfJsonValue(html, from);
  if (objectStart < 0) {
    return undefined;
  }

  const raw = extractJsonValue(html, objectStart, escaped);
  return escaped ? (JSON.parse(JSON.parse('"' + raw + '"')) as unknown) : (JSON.parse(raw) as unknown);
}

function indexOfJsonValue(source: string, from: number): number {
  for (let index = from; index < source.length; index += 1) {
    const char = source[index];
    if (char === "{" || char === "[") {
      return index;
    }
  }
  return -1;
}

function extractJsonValue(source: string, start: number, escaped: boolean): string {
  let depth = 0;
  let inString = false;
  let index = start;

  while (index < source.length) {
    if (escaped) {
      if (inString) {
        if (source[index] === "\\") {
          const next = source[index + 1];
          if (next === "u") {
            index += 6;
          } else if (next === '"') {
            inString = false;
            index += 2;
          } else {
            index += 2;
          }
          continue;
        }
        index += 1;
        continue;
      }
      if (source.startsWith('\\"', index)) {
        inString = true;
        index += 2;
        continue;
      }
    } else if (inString) {
      if (source[index] === "\\") {
        index += 2;
        continue;
      }
      if (source[index] === '"') {
        inString = false;
      }
      index += 1;
      continue;
    } else if (source[index] === '"') {
      inString = true;
      index += 1;
      continue;
    }

    const char = source[index];
    if (char === "[" || char === "{") {
      depth += 1;
    } else if (char === "]" || char === "}") {
      depth -= 1;
      if (depth === 0) {
        return source.slice(start, index + 1);
      }
    }
    index += 1;
  }

  throw new Error("Instagram embed payload was truncated");
}

function graphPermalink(media: InstagramGraphMedia): string {
  if (media.media_type === "VIDEO" || media.media_type === "REELS") {
    return `https://www.instagram.com/reel/${media.id}/`;
  }
  return `https://www.instagram.com/p/${media.id}/`;
}

function graphMediaItems(media: InstagramGraphMedia): MediaItem[] {
  const children = media.children?.data ?? [];
  if (children.length > 0) {
    return uniqueMedia(
      children.flatMap((child) => {
        if (!child.media_url) {
          return [];
        }
        if (child.media_type === "VIDEO") {
          return [{ kind: "video" as const, url: child.media_url }];
        }
        return [{ kind: "photo" as const, url: child.media_url }];
      }),
    );
  }

  if ((media.media_type === "VIDEO" || media.media_type === "REELS") && media.media_url) {
    return [{ kind: "video", url: media.media_url }];
  }

  if (media.media_url) {
    return [{ kind: "photo", url: media.media_url }];
  }

  return [];
}

function embedMediaItems(media: InstagramEmbedMedia): MediaItem[] {
  const children = media.edge_sidecar_to_children?.edges ?? [];
  if (children.length > 0) {
    return uniqueMedia(
      children.flatMap((edge) => mediaNodeToItem(edge.node) ?? []),
    );
  }
  const item = mediaNodeToItem(media);
  return item ? [item] : [];
}

function mediaNodeToItem(node?: InstagramEmbedNode): MediaItem | undefined {
  if (!node) {
    return undefined;
  }
  if (node.is_video || node.__typename === "GraphVideo") {
    if (node.video_url) {
      return { kind: "video", url: node.video_url };
    }
    return undefined;
  }
  if (node.display_url) {
    return { kind: "photo", url: node.display_url };
  }
  return undefined;
}

function needsVideoEnrichment(media: InstagramEmbedMedia): boolean {
  if ((media.is_video || media.__typename === "GraphVideo") && !media.video_url) {
    return true;
  }
  return (media.edge_sidecar_to_children?.edges ?? []).some(
    (edge) => (edge.node?.is_video || edge.node?.__typename === "GraphVideo") && !edge.node?.video_url,
  );
}

function previewImageUrls(mediaItems: MediaItem[], thumbnail?: string): string[] {
  const photos = mediaItems.filter((item) => item.kind === "photo").map((item) => item.url);
  if (photos.length > 0) {
    return unique(photos);
  }
  return thumbnail ? [thumbnail] : [];
}

function mediaTypeFromItems(mediaItems: MediaItem[]): string {
  if (mediaItems.length > 1) {
    return "CAROUSEL_ALBUM";
  }
  if (mediaItems[0]?.kind === "video") {
    return "VIDEO";
  }
  return "IMAGE";
}

function uniqueMedia(items: MediaItem[]): MediaItem[] {
  const seen = new Set<string>();
  const result: MediaItem[] = [];
  for (const item of items) {
    const key = `${item.kind}:${item.url}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(item);
  }
  return result;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

async function enrichEmbedVideos(items: RawContent[], username: string): Promise<RawContent[]> {
  const enriched: RawContent[] = [];
  for (const item of items) {
    if (item.metadata?.needsVideoEnrichment !== true) {
      enriched.push(item);
      continue;
    }
    const shortcode = shortcodeFromInstagramUrl(item.url);
    if (!shortcode) {
      enriched.push(item);
      continue;
    }
    try {
      const document = await fetchDocument(`https://www.instagram.com/p/${shortcode}/embed/`);
      const detailed = parseInstagramEmbed(document.body, username)[0];
      enriched.push(mergeEmbedMedia(item, detailed));
    } catch {
      enriched.push(item);
    }
  }
  return enriched;
}

function mergeEmbedMedia(base: RawContent, detailed?: RawContent): RawContent {
  if (!detailed) {
    return base;
  }
  const mediaItems = uniqueMedia([...(detailed.mediaItems ?? []), ...(base.mediaItems ?? [])]);
  const hasVideo = mediaItems.some((item) => item.kind === "video");
  return {
    ...base,
    url: detailed.url || base.url,
    imageUrls: unique([...(detailed.imageUrls ?? []), ...(base.imageUrls ?? [])]),
    mediaItems,
    metadata: {
      ...base.metadata,
      ...detailed.metadata,
      mediaItems,
      needsVideoEnrichment: hasVideo ? false : base.metadata?.needsVideoEnrichment,
    },
  };
}

function shortcodeFromInstagramUrl(url: string): string | undefined {
  try {
    const segment = new URL(url).pathname.split("/").filter(Boolean);
    const index = segment.findIndex((part) => part === "p" || part === "reel" || part === "reels" || part === "tv");
    if (index >= 0) {
      return segment[index + 1];
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function firstCaptionLine(caption: string): string | undefined {
  const line = caption
    .split("\n")
    .map((item) => item.trim())
    .find(Boolean);
  if (!line) {
    return undefined;
  }
  return line.length > 80 ? `${line.slice(0, 79).trimEnd()}…` : line;
}

function canUseRss(source: Pick<SourceRecord, "url" | "config">): boolean {
  if (isFeedUrl(source.url)) {
    return true;
  }
  const mode = source.config && typeof source.config === "object" ? source.config.mode : undefined;
  return mode === "rss";
}

function graphCredentials(source: Pick<SourceRecord, "config">): { token: string; igUserId: string } {
  const config = source.config && typeof source.config === "object" ? source.config : {};
  return {
    token: stringField(config, "accessToken") || process.env.INSTAGRAM_ACCESS_TOKEN || "",
    igUserId: stringField(config, "igUserId") || process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID || "",
  };
}

function stringField(config: Record<string, unknown>, key: string): string {
  const value = config[key];
  return typeof value === "string" ? value.trim() : "";
}

function instagramCredentialsMessage(username: string): string {
  return `No posts were returned for @${username}. The profile may be private.`;
}

async function fetchInstagramPosts(
  username: string,
  source: Pick<SourceRecord, "config">,
): Promise<RawContent[]> {
  const credentials = graphCredentials(source);
  if (credentials.token) {
    try {
      const fromGraph = await fetchInstagramMedia(username, credentials);
      if (fromGraph.length > 0) {
        return fromGraph;
      }
    } catch {
      // Use the public profile feed when Graph credentials are missing or invalid.
    }
  }

  try {
    const fromFeed = await fetchViaPublicProfileFeed(username);
    if (fromFeed.length > 0) {
      return fromFeed;
    }
  } catch {
    // Fall through to the public embed widget, which only includes a few posts.
  }

  return fetchViaPublicEmbed(username);
}

export type InstagramFeedItem = {
  id?: string;
  pk?: string | number;
  code?: string;
  media_type?: number;
  product_type?: string;
  taken_at?: number;
  caption?: { text?: string } | null;
  original_width?: number;
  original_height?: number;
  video_duration?: number;
  video_dash_manifest?: string;
  image_versions2?: { candidates?: Array<{ url?: string; width?: number; height?: number }> };
  video_versions?: Array<{
    url?: string;
    width?: number;
    height?: number;
    type?: number;
    bandwidth?: number;
  }>;
  carousel_media?: InstagramFeedItem[];
};

export function feedItemToRawContent(item: InstagramFeedItem, username: string): RawContent | undefined {
  const shortcode = item.code;
  const id = String(item.pk ?? String(item.id ?? "").split("_")[0] ?? shortcode ?? "");
  if (!id && !shortcode) {
    return undefined;
  }

  const caption = item.caption?.text?.trim() ?? "";
  const mediaItems = feedMediaItems(item);
  const imageUrls = previewImageUrls(mediaItems, bestImageUrl(item));
  const isVideo = item.media_type === MEDIA_VIDEO || item.product_type === "clips";
  const isCarousel = item.media_type === MEDIA_CAROUSEL || Boolean(item.carousel_media?.length);
  const publishedAt = item.taken_at ? new Date(item.taken_at * 1000) : undefined;

  return {
    externalId: id || String(shortcode),
    title: firstCaptionLine(caption) || `@${username}`,
    text: caption || `New Instagram post from @${username}`,
    url: shortcode
      ? `https://www.instagram.com/${isVideo && !isCarousel ? "reel" : "p"}/${shortcode}/`
      : `https://www.instagram.com/${username}/`,
    imageUrls,
    mediaItems,
    author: username,
    publishedAt: publishedAt && !Number.isNaN(publishedAt.getTime()) ? publishedAt : undefined,
    metadata: {
      mediaType: isCarousel ? "CAROUSEL_ALBUM" : isVideo ? "VIDEO" : "IMAGE",
      username,
      via: "profile_feed",
      mediaItems,
    },
  };
}

async function fetchViaPublicProfileFeed(username: string): Promise<RawContent[]> {
  const headers = await createInstagramWebSession(username);
  const collected: InstagramFeedItem[] = [];
  let maxId: string | undefined;

  for (let page = 0; page < FEED_MAX_PAGES; page += 1) {
    const url = new URL(`https://www.instagram.com/api/v1/feed/user/${encodeURIComponent(username)}/username/`);
    url.searchParams.set("count", String(FEED_PAGE_SIZE));
    if (maxId) {
      url.searchParams.set("max_id", maxId);
    }

    const payload = await fetchInstagramJson<{
      items?: InstagramFeedItem[];
      more_available?: boolean;
      next_max_id?: string;
      status?: string;
      message?: string;
    }>(url, headers);

    collected.push(...(payload.items ?? []));
    if (!payload.more_available || !payload.next_max_id) {
      break;
    }
    maxId = payload.next_max_id;
    await delay(120);
  }

  return uniqueByExternalId(
    collected
      .map((item) => feedItemToRawContent(item, username))
      .filter((item): item is RawContent => item !== undefined),
  );
}

async function createInstagramWebSession(username: string): Promise<HeadersInit> {
  const home = await fetch("https://www.instagram.com/", {
    headers: {
      "user-agent": instagramBrowserUa(),
      accept: "text/html,application/xhtml+xml",
      "sec-fetch-site": "none",
      "sec-fetch-mode": "navigate",
      "sec-fetch-dest": "document",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(20_000),
  });

  const cookies = readSetCookies(home);
  const cookieHeader = cookies.map((cookie) => cookie.split(";")[0]).join("; ");
  const csrf =
    cookies
      .find((cookie) => cookie.startsWith("csrftoken="))
      ?.split(";")[0]
      ?.split("=")[1] ?? "";

  if (!cookieHeader) {
    throw new Error("Instagram did not issue a session cookie");
  }

  return {
    "user-agent": instagramBrowserUa(),
    accept: "application/json",
    "x-ig-app-id": INSTAGRAM_WEB_APP_ID,
    "x-requested-with": "XMLHttpRequest",
    "x-csrftoken": csrf,
    referer: `https://www.instagram.com/${username}/reels/`,
    "sec-fetch-site": "same-origin",
    "sec-fetch-mode": "cors",
    "sec-fetch-dest": "empty",
    cookie: cookieHeader,
  };
}

async function fetchInstagramJson<T>(url: URL, headers: HeadersInit): Promise<T> {
  const response = await fetch(url, {
    headers,
    redirect: "follow",
    signal: AbortSignal.timeout(20_000),
  });
  const payload = (await response.json().catch(() => ({}))) as T & { message?: string; status?: string };
  if (!response.ok) {
    throw new AppError({
      code: "SOURCE_FETCH_FAILED",
      message: payload.message ?? `Instagram profile feed failed with HTTP ${response.status}`,
      retryable: response.status >= 500,
    });
  }
  return payload;
}

function feedMediaItems(item: InstagramFeedItem): MediaItem[] {
  if (item.media_type === MEDIA_CAROUSEL && item.carousel_media?.length) {
    return uniqueMedia(item.carousel_media.flatMap((child) => feedNodeToItem(child) ?? []));
  }
  const single = feedNodeToItem(item);
  return single ? [single] : [];
}

function feedNodeToItem(item: InstagramFeedItem): MediaItem | undefined {
  if (item.media_type === MEDIA_VIDEO || item.product_type === "clips" || (item.video_versions?.length ?? 0) > 0) {
    const progressive = bestProgressiveVideo(item);
    const dash = parseInstagramDashManifest(item.video_dash_manifest);
    if (!progressive && !dash) {
      return undefined;
    }
    return {
      kind: "video",
      url: progressive?.url ?? dash?.videoUrl ?? "",
      width: item.original_width ?? dash?.width ?? progressive?.width,
      height: item.original_height ?? dash?.height ?? progressive?.height,
      duration: item.video_duration,
      thumbnailUrl: bestImageUrl(item),
      dashVideoUrl: dash?.videoUrl,
      dashAudioUrl: dash?.audioUrl,
    };
  }
  const url = bestImageUrl(item);
  return url ? { kind: "photo", url } : undefined;
}

export function parseInstagramDashManifest(
  xml: string | undefined,
): { videoUrl: string; audioUrl?: string; width: number; height: number; bandwidth: number } | undefined {
  if (!xml) {
    return undefined;
  }
  const decoded = xml.replace(/&amp;/g, "&");
  const videos: Array<{ url: string; width: number; height: number; bandwidth: number }> = [];
  const representations = decoded.matchAll(
    /<Representation\b([^>]*)>[\s\S]*?<BaseURL>([^<]+)<\/BaseURL>/gi,
  );
  for (const match of representations) {
    const attrs = match[1] ?? "";
    const url = match[2]?.trim();
    if (!url || !/^https?:\/\//i.test(url)) {
      continue;
    }
    const width = Number(attrs.match(/\bwidth="(\d+)"/i)?.[1] ?? 0);
    const height = Number(attrs.match(/\bheight="(\d+)"/i)?.[1] ?? 0);
    const bandwidth = Number(attrs.match(/\bbandwidth="(\d+)"/i)?.[1] ?? 0);
    const mime = attrs.match(/\bmimeType="([^"]+)"/i)?.[1] ?? "";
    if (mime.startsWith("audio/")) {
      continue;
    }
    if (width > 0 && height > 0) {
      videos.push({ url, width, height, bandwidth });
    }
  }
  videos.sort((left, right) => right.width * right.height - left.width * left.height || right.bandwidth - left.bandwidth);
  const best = videos[0];
  if (!best) {
    return undefined;
  }

  const audioBlock = decoded.match(/<AdaptationSet[^>]*contentType="audio"[\s\S]*?<\/AdaptationSet>/i)?.[0]
    ?? decoded.match(/<Representation[^>]*mimeType="audio\/[^"]+"[^>]*>[\s\S]*?<\/Representation>/i)?.[0];
  const audioUrl = audioBlock?.match(/<BaseURL>([^<]+)<\/BaseURL>/i)?.[1]?.trim();

  return {
    videoUrl: best.url,
    audioUrl: audioUrl && /^https?:\/\//i.test(audioUrl) ? audioUrl : undefined,
    width: best.width,
    height: best.height,
    bandwidth: best.bandwidth,
  };
}

function bestProgressiveVideo(
  item: InstagramFeedItem,
): { url: string; width?: number; height?: number } | undefined {
  const ranked = [...(item.video_versions ?? [])]
    .filter((version) => Boolean(version.url))
    .sort((left, right) => scoreProgressiveVideo(right) - scoreProgressiveVideo(left));
  const best = ranked[0];
  return best?.url ? { url: best.url, width: best.width, height: best.height } : undefined;
}

function scoreProgressiveVideo(version: {
  url?: string;
  width?: number;
  height?: number;
  type?: number;
  bandwidth?: number;
}): number {
  const pixels = (version.width ?? 0) * Math.max(version.height ?? 1, 1);
  const bandwidth = version.bandwidth ?? 0;
  const h264Bonus = version.type === 101 || version.type == null ? 1_000_000_000 : 0;
  return h264Bonus + bandwidth + pixels;
}

function bestImageUrl(item: InstagramFeedItem): string | undefined {
  const ranked = [...(item.image_versions2?.candidates ?? [])].sort(
    (left, right) => (right.width ?? 0) - (left.width ?? 0),
  );
  return ranked[0]?.url;
}

function uniqueByExternalId(items: RawContent[]): RawContent[] {
  const seen = new Set<string>();
  const result: RawContent[] = [];
  for (const item of items) {
    const key = item.externalId || item.url;
    if (seen.has(key) || seen.has(item.url)) {
      continue;
    }
    seen.add(key);
    seen.add(item.url);
    result.push(item);
  }
  return result;
}

function instagramBrowserUa(): string {
  return "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
}

function readSetCookies(response: Response): string[] {
  if (typeof response.headers.getSetCookie === "function") {
    return response.headers.getSetCookie();
  }
  const header = response.headers.get("set-cookie");
  return header ? [header] : [];
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchViaPublicEmbed(username: string): Promise<RawContent[]> {
  const document = await fetchDocument(`https://www.instagram.com/${username}/embed/`);
  const items = parseInstagramEmbed(document.body, username);
  return enrichEmbedVideos(items, username);
}

async function fetchInstagramMedia(
  username: string,
  credentials: { token: string; igUserId: string },
): Promise<RawContent[]> {
  const media = credentials.igUserId
    ? await fetchViaBusinessDiscovery(username, credentials)
    : await fetchViaInstagramLogin(credentials.token);

  return media
    .map((item) => mediaToRawContent(item, username))
    .filter((item): item is RawContent => item !== undefined);
}

async function fetchViaBusinessDiscovery(
  username: string,
  credentials: { token: string; igUserId: string },
): Promise<InstagramGraphMedia[]> {
  const collected: InstagramGraphMedia[] = [];
  let after: string | undefined;

  for (let page = 0; page < GRAPH_MAX_PAGES; page += 1) {
    const mediaSelection = after
      ? `media.after(${after}).limit(${GRAPH_PAGE_SIZE}){${mediaFields()}}`
      : `media.limit(${GRAPH_PAGE_SIZE}){${mediaFields()}}`;
    const fields = `business_discovery.username(${username}){username,name,${mediaSelection}}`;
    const payload = await graphGet<{
      business_discovery?: {
        username?: string;
        media?: { data?: InstagramGraphMedia[]; paging?: { cursors?: { after?: string } } };
      };
    }>(`https://graph.facebook.com/${GRAPH_VERSION}/${credentials.igUserId}`, {
      fields,
      access_token: credentials.token,
    });

    const pageItems = payload.business_discovery?.media?.data ?? [];
    collected.push(...pageItems);
    after = payload.business_discovery?.media?.paging?.cursors?.after;
    if (!after || pageItems.length === 0) {
      break;
    }
  }

  if (collected.length === 0) {
    throw new Error(
      `No posts returned for @${username}. The Instagram account must be a Business or Creator account, and the token must belong to a professional Instagram account.`,
    );
  }
  return collected;
}

async function fetchViaInstagramLogin(token: string): Promise<InstagramGraphMedia[]> {
  const collected: InstagramGraphMedia[] = [];
  let next:
    | string
    | undefined = `https://graph.instagram.com/${GRAPH_VERSION}/me/media?fields=${encodeURIComponent(mediaFields())}&limit=${GRAPH_PAGE_SIZE}&access_token=${encodeURIComponent(token)}`;

  for (let page = 0; page < GRAPH_MAX_PAGES && next; page += 1) {
    const payload = await graphGetUrl<{ data?: InstagramGraphMedia[]; paging?: { next?: string } }>(next);
    collected.push(...(payload.data ?? []));
    next = payload.paging?.next;
  }
  return collected;
}

function mediaFields(): string {
  return "id,caption,media_type,media_url,permalink,timestamp,thumbnail_url,children{media_url,media_type,thumbnail_url}";
}

async function graphGet<T>(url: string, query: Record<string, string>): Promise<T> {
  const target = new URL(url);
  for (const [key, value] of Object.entries(query)) {
    target.searchParams.set(key, value);
  }
  return graphGetUrl<T>(target.toString());
}

async function graphGetUrl<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  const payload = (await response.json()) as T & { error?: { message?: string; type?: string } };
  if (!response.ok || payload.error) {
    throw new AppError({
      code: "SOURCE_FETCH_FAILED",
      message: payload.error?.message ?? `Instagram Graph API failed with HTTP ${response.status}`,
      retryable: response.status >= 500,
    });
  }
  return payload;
}
