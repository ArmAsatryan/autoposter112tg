import { createHash } from "node:crypto";

export function hashContent(input: { url: string; title?: string; text: string }): string {
  const normalizedUrl = canonicalizeUrl(input.url);
  const text = normalizeText(`${input.title ?? ""}\n${input.text}`);
  return createHash("sha256").update(`${normalizedUrl}\n${text}`).digest("hex");
}

export function canonicalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    const drop = new Set(["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid"]);
    for (const key of [...parsed.searchParams.keys()]) {
      if (drop.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.hostname = parsed.hostname.toLowerCase();
    if ((parsed.protocol === "https:" && parsed.port === "443") || (parsed.protocol === "http:" && parsed.port === "80")) {
      parsed.port = "";
    }
    let href = parsed.toString();
    if (href.endsWith("/") && parsed.pathname === "/") {
      href = href.slice(0, -1);
    }
    return href;
  } catch {
    return url.trim();
  }
}

export function normalizeText(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

export function textSimilarity(left: string, right: string): number {
  const leftTokens = new Set(tokenize(left));
  const rightTokens = new Set(tokenize(right));
  if (leftTokens.size === 0 || rightTokens.size === 0) {
    return 0;
  }
  let overlap = 0;
  for (const token of leftTokens) {
    if (rightTokens.has(token)) {
      overlap += 1;
    }
  }
  return overlap / Math.max(leftTokens.size, rightTokens.size);
}

function tokenize(value: string): string[] {
  return normalizeText(value)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 2);
}
