import { config } from "../config.js";
import { fetchText, stripTags, truncate } from "../html.js";
import type { Candidate } from "../types.js";

export async function loadLinkedInCandidates(): Promise<Candidate[]> {
  if (!config.linkedinRssUrl) {
    console.warn(
      "LinkedIn RSS is not configured. Set LINKEDIN_RSS_URL to syndicate company posts. LinkedIn itself requires a login.",
    );
    return [];
  }

  const xml = await fetchText(config.linkedinRssUrl);
  return parseRss(xml);
}

function parseRss(xml: string): Candidate[] {
  const items: Candidate[] = [];

  for (const block of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const item = block[1];
    const title = rssField(item, "title");
    const url = rssField(item, "link") || rssField(item, "guid");
    if (!title || !url) {
      continue;
    }

    const description = rssField(item, "description") || rssField(item, "content:encoded") || title;
    const publishedAt = parseRssDate(rssField(item, "pubDate") || rssField(item, "updated"));

    items.push({
      id: `linkedin:${url}`,
      source: "linkedin",
      title: truncate(title, 180),
      summary: truncate(description, 420),
      url,
      imageUrl: rssImage(item, description),
      publishedAt,
    });
  }

  return items;
}

function rssField(item: string, tag: string): string {
  const cdata = new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></${tag}>`, "i").exec(item);
  if (cdata?.[1]) {
    return stripTags(cdata[1]);
  }

  const plain = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i").exec(item);
  return plain?.[1] ? stripTags(plain[1]) : "";
}

function parseRssDate(value: string): Date | undefined {
  if (!value) {
    return undefined;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function rssImage(item: string, description: string): string | undefined {
  const enclosure = /<enclosure[^>]*url="([^"]+)"[^>]*>/i.exec(item)?.[1];
  const media = /<media:content[^>]*url="([^"]+)"[^>]*>/i.exec(item)?.[1];
  const inline = /<img[^>]*src="([^"]+)"/i.exec(item)?.[1] ?? /<img[^>]*src="([^"]+)"/i.exec(description)?.[1];
  return enclosure || media || inline;
}
