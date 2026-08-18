import { config } from "../config.js";
import {
  fetchText,
  firstMatch,
  parseLooseDate,
  resolveUrl,
  stripTags,
  truncate,
} from "../html.js";
import type { Candidate } from "../types.js";

const NEWSROOM_URL = `${config.firebirdBaseUrl}/newsroom.html`;

export async function loadWebsiteCandidates(): Promise<Candidate[]> {
  const html = await fetchText(NEWSROOM_URL);
  const cardImages = parseNewsCardImages(html);
  const listings = parseNewsroom(html, cardImages);
  const articles: Candidate[] = [];

  for (const listing of listings) {
    if (!listing.url.startsWith(config.firebirdBaseUrl) || !listing.url.includes("/news-")) {
      articles.push(listing);
      continue;
    }

    try {
      articles.push(await loadArticle(listing));
    } catch (error) {
      console.warn(`Skipping article ${listing.url}: ${String(error)}`);
      articles.push(listing);
    }
  }

  return articles;
}

function parseNewsCardImages(html: string): Map<string, string> {
  const images = new Map<string, string>();

  for (const match of html.matchAll(/<article class="news-card"[\s\S]*?<\/article>/g)) {
    const card = match[0];
    const src = firstMatch(card, /<img[^>]*src="([^"]+)"/);
    const href = firstMatch(card, /<a class="link-read" href="([^"]+)"/);
    if (!src || !href) {
      continue;
    }
    images.set(resolveUrl(config.firebirdBaseUrl, href), resolveUrl(config.firebirdBaseUrl, src));
  }

  return images;
}

function parseNewsroom(html: string, cardImages: Map<string, string>): Candidate[] {
  const listings: Candidate[] = [];
  const seen = new Set<string>();
  const rowPattern =
    /<a class="nr-row"[^>]*href="([^"]+)"[\s\S]*?<span class="nr-row-title">([\s\S]*?)<\/span>/g;

  for (const match of html.matchAll(rowPattern)) {
    const url = resolveUrl(config.firebirdBaseUrl, match[1]);
    if (seen.has(url) || url.endsWith("#")) {
      continue;
    }

    seen.add(url);
    const title = stripTags(match[2]);
    listings.push({
      id: `website:${url}`,
      source: "website",
      title,
      summary: title,
      url,
      imageUrl: cardImages.get(url),
    });
  }

  return listings;
}

async function loadArticle(listing: Candidate): Promise<Candidate> {
  const html = await fetchText(listing.url);
  const title = stripTags(firstMatch(html, /<h1>([\s\S]*?)<\/h1>/) ?? listing.title);
  const caption = stripTags(firstMatch(html, /<p class="caption">([\s\S]*?)<\/p>/) ?? "");
  const hero = firstMatch(
    html,
    /<div class="news-article-hero"[\s\S]*?<img src="([^"]+)"/,
  );
  const firstParagraph = firstMatch(
    html,
    /<div class="news-article-body"[\s\S]*?<p>([\s\S]*?)<\/p>/,
  );

  return {
    ...listing,
    title,
    summary: truncate(stripTags(firstParagraph ?? listing.summary), 420),
    imageUrl: hero ? resolveUrl(config.firebirdBaseUrl, hero) : listing.imageUrl,
    publishedAt: parseLooseDate(caption),
  };
}
