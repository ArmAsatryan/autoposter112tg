const USER_AGENT = "FirebirdTelegramBot/1.0 (+https://t.me/firebirdai)";

export async function fetchText(url: string): Promise<string> {
  const response = await request(url, "text/html,application/rss+xml,application/xml,text/xml;q=0.9,*/*;q=0.8");
  return response.text();
}

export async function fetchBytes(url: string): Promise<{ bytes: Buffer; contentType: string }> {
  const response = await request(url, "image/jpeg,image/png,image/webp,image/*;q=0.9,*/*;q=0.5", 60_000);
  const contentType = response.headers.get("content-type") ?? "application/octet-stream";
  return {
    bytes: Buffer.from(await response.arrayBuffer()),
    contentType,
  };
}

async function request(url: string, accept: string, timeoutMs = 20_000): Promise<Response> {
  const response = await fetch(url, {
    headers: {
      accept,
      "user-agent": USER_AGENT,
    },
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`GET ${url} failed with ${response.status}`);
  }

  return response;
}

export function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCharCode(Number.parseInt(code, 16)),
    );
}

export function stripTags(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function resolveUrl(baseUrl: string, maybeRelative: string): string {
  return new URL(maybeRelative, `${baseUrl}/`).toString();
}

export function firstMatch(html: string, pattern: RegExp): string | undefined {
  const match = pattern.exec(html);
  return match?.[1]?.trim();
}

export function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }

  const sliced = value.slice(0, maxLength - 1);
  const boundary = sliced.lastIndexOf(" ");
  return `${(boundary > 40 ? sliced.slice(0, boundary) : sliced).trim()}…`;
}

export function parseLooseDate(value: string | undefined): Date | undefined {
  if (!value) {
    return undefined;
  }

  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed;
  }

  const monthMatch = value.match(
    /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+\d{4}\b/i,
  );
  if (!monthMatch) {
    return undefined;
  }

  const fromCaption = new Date(monthMatch[0]);
  return Number.isNaN(fromCaption.getTime()) ? undefined : fromCaption;
}

export function significantWords(value: string): Set<string> {
  return new Set(
    value
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length > 3),
  );
}

export function titlesOverlap(left: string, right: string): boolean {
  const leftWords = significantWords(left);
  const rightWords = significantWords(right);
  if (leftWords.size === 0 || rightWords.size === 0) {
    return false;
  }

  let shared = 0;
  for (const word of leftWords) {
    if (rightWords.has(word)) {
      shared += 1;
    }
  }

  const smaller = Math.min(leftWords.size, rightWords.size);
  return shared >= 5 && shared / smaller >= 0.5;
}
