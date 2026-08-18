import { AppError, type MediaItem } from "@publisher/shared";
import { isUsableImageUrl, isUsableVideoUrl } from "./format.js";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const MAX_BYTES = 9 * 1024 * 1024;
const MIN_EDGE = 200;

export type PreparedPhoto = {
  bytes: Buffer;
  filename: string;
  contentType: "image/jpeg";
};

export async function prepareTelegramPhoto(imageUrl: string): Promise<PreparedPhoto | undefined> {
  if (!isUsableImageUrl(imageUrl)) {
    return undefined;
  }

  let sharp: typeof import("sharp");
  try {
    sharp = (await import("sharp")).default;
  } catch {
    throw new AppError({
      code: "IMAGE_DOWNLOAD_FAILED",
      message: "Image processing is unavailable (sharp is not installed)",
      retryable: false,
    });
  }

  const downloaded = await downloadImage(imageUrl);
  let quality = 82;
  let longestEdge = 1920;
  let output = await compress(sharp, downloaded, longestEdge, quality);

  while (output.length > MAX_BYTES && (quality > 45 || longestEdge > 960)) {
    if (quality > 45) {
      quality -= 8;
    } else {
      longestEdge = Math.max(960, Math.floor(longestEdge * 0.8));
    }
    output = await compress(sharp, downloaded, longestEdge, quality);
  }

  if (output.length > MAX_BYTES) {
    throw new AppError({
      code: "IMAGE_DOWNLOAD_FAILED",
      message: "Image is too large after compression",
      retryable: false,
    });
  }

  const meta = await sharp(output).metadata();
  if ((meta.width ?? 0) < MIN_EDGE || (meta.height ?? 0) < MIN_EDGE) {
    return undefined;
  }

  return { bytes: output, filename: "photo.jpg", contentType: "image/jpeg" };
}

async function downloadImage(url: string): Promise<Buffer> {
  return downloadMedia(url, 15 * 1024 * 1024, 20_000);
}

export type PreparedVideo = {
  bytes: Buffer;
  filename: string;
  contentType: "video/mp4";
  width?: number;
  height?: number;
  duration?: number;
  thumbnail?: PreparedPhoto;
};

const MAX_VIDEO_BYTES = 49 * 1024 * 1024;

export async function prepareTelegramVideo(source: string | MediaItem): Promise<PreparedVideo | undefined> {
  const item: MediaItem = typeof source === "string" ? { kind: "video", url: source } : source;
  const progressiveUrl = item.url && isUsableVideoUrl(item.url) ? item.url : undefined;
  const dashVideoUrl = item.dashVideoUrl && isUsableVideoUrl(item.dashVideoUrl) ? item.dashVideoUrl : undefined;
  if (!progressiveUrl && !dashVideoUrl) {
    return undefined;
  }

  const thumbnail = item.thumbnailUrl
    ? await prepareTelegramPhoto(item.thumbnailUrl).catch(() => undefined)
    : undefined;

  const dash = dashVideoUrl ? await transcodeInstagramDash(item).catch(() => undefined) : undefined;
  const downloaded = dash ?? (progressiveUrl ? await downloadMedia(progressiveUrl, MAX_VIDEO_BYTES, 90_000) : undefined);
  if (!downloaded || downloaded.byteLength < 1024) {
    return undefined;
  }

  return {
    bytes: downloaded,
    filename: "video.mp4",
    contentType: "video/mp4",
    width: evenDimension(item.width),
    height: evenDimension(item.height),
    duration: item.duration && item.duration > 0 ? Math.round(item.duration) : undefined,
    thumbnail,
  };
}

async function transcodeInstagramDash(item: MediaItem): Promise<Buffer | undefined> {
  if (!item.dashVideoUrl || !(await hasFfmpeg())) {
    return undefined;
  }

  const video = await downloadMedia(item.dashVideoUrl, MAX_VIDEO_BYTES, 90_000);
  const audio = item.dashAudioUrl
    ? await downloadMedia(item.dashAudioUrl, MAX_VIDEO_BYTES, 60_000).catch(() => undefined)
    : undefined;
  if (video.byteLength < 1024) {
    return undefined;
  }

  const dir = await mkdtemp(join(tmpdir(), "tap-video-"));
  const videoPath = join(dir, "video.mp4");
  const audioPath = join(dir, "audio.m4a");
  const outputPath = join(dir, "out.mp4");
  try {
    await writeFile(videoPath, video);
    const args = ["-y", "-i", videoPath];
    if (audio && audio.byteLength > 0) {
      await writeFile(audioPath, audio);
      args.push("-i", audioPath, "-map", "0:v:0", "-map", "1:a:0");
    } else {
      args.push("-map", "0:v:0", "-an");
    }

    const width = evenDimension(item.width) ?? 1080;
    const height = evenDimension(item.height) ?? 1920;
    args.push(
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "20",
      "-pix_fmt",
      "yuv420p",
      "-profile:v",
      "high",
      "-level",
      "4.1",
      "-vf",
      `scale=${width}:${height}:force_original_aspect_ratio=decrease:force_divisible_by=2`,
    );
    if (audio && audio.byteLength > 0) {
      args.push("-c:a", "aac", "-b:a", "160k", "-ac", "2");
    }
    args.push("-movflags", "+faststart", outputPath);

    await execFileAsync(process.env.FFMPEG_PATH || "ffmpeg", args, { timeout: 120_000, maxBuffer: 16 * 1024 * 1024 });
    const output = await readFile(outputPath);
    if (output.byteLength < 1024 || output.byteLength > MAX_VIDEO_BYTES) {
      return undefined;
    }
    return output;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function hasFfmpeg(): Promise<boolean> {
  try {
    await execFileAsync(process.env.FFMPEG_PATH || "ffmpeg", ["-version"], { timeout: 5_000 });
    return true;
  } catch {
    return false;
  }
}

function evenDimension(value: number | undefined): number | undefined {
  if (!value || value < 2) {
    return undefined;
  }
  return Math.round(value / 2) * 2;
}

export async function downloadMedia(url: string, maxBytes: number, timeoutMs: number): Promise<Buffer> {
  const response = await fetch(url, {
    headers: await downloadHeaders(url),
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "follow",
  });
  if (!response.ok) {
    throw new AppError({
      code: "IMAGE_DOWNLOAD_FAILED",
      message: `Media download failed with HTTP ${response.status}`,
      retryable: response.status >= 500,
    });
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength > maxBytes) {
    throw new AppError({
      code: "IMAGE_DOWNLOAD_FAILED",
      message: "Remote media is too large",
      retryable: false,
    });
  }
  return buffer;
}

let instagramCookieCache: { header: string; expiresAt: number } | undefined;

async function downloadHeaders(url: string): Promise<HeadersInit> {
  try {
    const host = new URL(url).hostname;
    if (host.includes("instagram") || host.includes("cdninstagram") || host.includes("fbcdn")) {
      return {
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        referer: "https://www.instagram.com/",
        accept: "*/*",
        cookie: await instagramCookieHeader(),
      };
    }
  } catch {
    // fall through
  }
  return { "user-agent": "TelegramAutoPublisher/0.1" };
}

async function instagramCookieHeader(): Promise<string> {
  if (instagramCookieCache && instagramCookieCache.expiresAt > Date.now()) {
    return instagramCookieCache.header;
  }
  try {
    const home = await fetch("https://www.instagram.com/", {
      headers: {
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        accept: "text/html",
        "sec-fetch-site": "none",
        "sec-fetch-mode": "navigate",
        "sec-fetch-dest": "document",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(15_000),
    });
    const cookies = typeof home.headers.getSetCookie === "function" ? home.headers.getSetCookie() : [];
    const header = cookies.map((cookie) => cookie.split(";")[0]).join("; ");
    instagramCookieCache = { header, expiresAt: Date.now() + 8 * 60_000 };
    return header;
  } catch {
    return "";
  }
}

async function compress(
  sharp: typeof import("sharp").default,
  bytes: Buffer,
  longestEdge: number,
  quality: number,
): Promise<Buffer> {
  return sharp(bytes)
    .rotate()
    .resize({
      width: longestEdge,
      height: longestEdge,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality, mozjpeg: true })
    .toBuffer();
}
