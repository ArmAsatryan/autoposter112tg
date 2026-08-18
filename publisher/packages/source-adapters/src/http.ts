const USER_AGENT = "TelegramAutoPublisher/0.1 (+https://github.com/telegram-auto-publisher)";
const MAX_BYTES = 2_000_000;

export type FetchedDocument = {
  url: string;
  contentType: string;
  body: string;
};

export async function fetchDocument(url: string, timeoutMs = 15_000): Promise<FetchedDocument> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Invalid URL");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http and https URLs are allowed");
  }

  const response = await fetch(parsed, {
    headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml,application/xml,application/rss+xml,application/atom+xml,application/json;q=0.9,*/*;q=0.8" },
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`Fetch failed with HTTP ${response.status}`);
  }

  const contentLength = Number(response.headers.get("content-length") ?? "0");
  if (contentLength > MAX_BYTES) {
    throw new Error("Remote document is too large");
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength > MAX_BYTES) {
    throw new Error("Remote document is too large");
  }

  return {
    url: response.url || parsed.toString(),
    contentType: response.headers.get("content-type") ?? "",
    body: buffer.toString("utf8"),
  };
}

export function resolveUrl(base: string, maybeRelative: string): string {
  try {
    return new URL(maybeRelative, base).toString();
  } catch {
    return maybeRelative;
  }
}

export function stripHtml(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function looksLikeFeed(contentType: string, body: string): boolean {
  const type = contentType.toLowerCase();
  if (type.includes("rss") || type.includes("atom") || type.includes("xml")) {
    return /<(rss|feed|rdf:RDF)\b/i.test(body);
  }
  return /^\s*</.test(body) && /<(rss|feed)\b/i.test(body);
}
