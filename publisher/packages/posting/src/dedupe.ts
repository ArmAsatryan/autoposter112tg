import { Prisma } from "@prisma/client";
import type { NormalizedContent } from "@publisher/shared";
import { canonicalizeUrl, hashContent, normalizeText, textSimilarity } from "./hash.js";

export type DuplicateReason = "externalId" | "url" | "contentHash" | "similarity";

export type DuplicateCheckResult =
  | { duplicate: false; originalUrl: string; contentHash: string }
  | { duplicate: true; reason: DuplicateReason; originalUrl: string; contentHash: string };

export function buildDedupeKeys(content: NormalizedContent): { originalUrl: string; contentHash: string } {
  return {
    originalUrl: canonicalizeUrl(content.url),
    contentHash: hashContent({ url: content.url, title: content.title, text: content.text }),
  };
}

export function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export function similarityDuplicate(
  candidate: { title?: string; text: string },
  existing: Array<{ title?: string | null; content: string }>,
  threshold = 0.92,
): boolean {
  const candidateText = normalizeText(`${candidate.title ?? ""} ${candidate.text}`);
  return existing.some((item) => {
    const existingText = normalizeText(`${item.title ?? ""} ${item.content}`);
    return textSimilarity(candidateText, existingText) >= threshold;
  });
}
