import sharp from "sharp";
import { fetchBytes } from "./html.js";

const MAX_BYTES = 9 * 1024 * 1024;
const MIN_USEFUL_EDGE = 320;

export type TelegramPhoto = {
  bytes: Buffer;
  filename: string;
  contentType: "image/jpeg";
};

export async function prepareTelegramPhoto(imageUrl: string): Promise<TelegramPhoto | undefined> {
  if (!isUsableImageUrl(imageUrl)) {
    return undefined;
  }

  const downloaded = await fetchBytes(imageUrl);
  let quality = 82;
  let longestEdge = 1920;
  let output = await compress(downloaded.bytes, longestEdge, quality);

  while (output.length > MAX_BYTES && (quality > 45 || longestEdge > 960)) {
    if (output.length > MAX_BYTES && quality > 45) {
      quality -= 8;
    } else {
      longestEdge = Math.max(960, Math.floor(longestEdge * 0.8));
    }
    output = await compress(downloaded.bytes, longestEdge, quality);
  }

  if (output.length > MAX_BYTES) {
    throw new Error(`Compressed photo is still ${output.length} bytes`);
  }

  const meta = await sharp(output).metadata();
  if ((meta.width ?? 0) < MIN_USEFUL_EDGE || (meta.height ?? 0) < MIN_USEFUL_EDGE) {
    return undefined;
  }

  return {
    bytes: output,
    filename: "photo.jpg",
    contentType: "image/jpeg",
  };
}

export function isUsableImageUrl(url: string): boolean {
  const path = new URL(url).pathname.toLowerCase();
  if (path.endsWith(".svg") || path.includes("logo")) {
    return false;
  }
  return /\.(jpe?g|png|webp|gif)$/i.test(path);
}

async function compress(bytes: Buffer, longestEdge: number, quality: number): Promise<Buffer> {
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
