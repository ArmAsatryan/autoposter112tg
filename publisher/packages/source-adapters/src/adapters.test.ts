import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import Parser from "rss-parser";
import { toRawContent } from "./adapters/rss.js";
import { defaultNormalize } from "./normalize.js";
import { getAdapter } from "./registry.js";
import { LinkedInAdapter } from "./adapters/linkedin.js";
import { extractInstagramUsername, feedItemToRawContent, mediaToRawContent, parseInstagramDashManifest, parseInstagramEmbed } from "./adapters/instagram.js";

const fixture = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), "__fixtures__/feed.xml"),
  "utf8",
);

describe("RSS adapter parsing", () => {
  it("extracts title, url, text and image from a feed item", async () => {
    const parser = new Parser();
    const feed = await parser.parseString(fixture);
    const raw = toRawContent(feed.items[0]!, "https://example.com/rss.xml");
    expect(raw?.title).toBe("Article 123");
    expect(raw?.url).toBe("https://example.com/news/article-123");
    expect(raw?.imageUrls).toContain("https://example.com/hero.jpg");

    const normalized = await defaultNormalize(
      {
        id: "src-1",
        channelId: "ch-1",
        type: "RSS",
        name: "Example",
        url: "https://example.com/rss.xml",
        isActive: true,
        fetchIntervalMinutes: 15,
      },
      raw!,
    );
    expect(normalized.externalId).toBe("article-123");
    expect(normalized.text).toContain("OpenAI");
  });
});

describe("adapter registry", () => {
  it("resolves adapters by source type without coupling to publish logic", () => {
    expect(getAdapter({ type: "WEBSITE", url: "https://example.com" }).type).toBe("WEBSITE");
    expect(getAdapter({ type: "RSS", url: "https://example.com/rss.xml" }).type).toBe("RSS");
    expect(getAdapter({ type: "LINKEDIN", url: "https://linkedin.com/company/x" }).type).toBe("LINKEDIN");
    expect(getAdapter({ type: "INSTAGRAM", url: "https://www.instagram.com/cop17armenia/" }).type).toBe(
      "INSTAGRAM",
    );
  });
});

describe("LinkedIn adapter", () => {
  it("rejects a LinkedIn HTML page that is not an RSS feed", async () => {
    const adapter = new LinkedInAdapter();
    const result = await adapter.validate({
      type: "LINKEDIN",
      name: "Company",
      url: "https://www.linkedin.com/company/fire-bird-ai/posts/?feedView=all",
    });
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/RSS|API/i);
  });
});

describe("Instagram adapter", () => {
  it("extracts a profile username from a public Instagram URL", () => {
    expect(extractInstagramUsername("https://www.instagram.com/cop17armenia/")).toBe("cop17armenia");
    expect(extractInstagramUsername("https://www.instagram.com/cop17armenia/reels/")).toBe("cop17armenia");
    expect(extractInstagramUsername("https://www.instagram.com/p/SHORTCODE/")).toBeUndefined();
  });

  it("turns Graph API media into photo + caption content", () => {
    const raw = mediaToRawContent(
      {
        id: "media-1",
        caption: "COP17 opens in Armenia.\nMore details soon.",
        media_type: "IMAGE",
        media_url: "https://scontent.cdninstagram.com/v/t51/photo.jpg",
        permalink: "https://www.instagram.com/p/ABC/",
        timestamp: "2026-08-18T10:00:00+0000",
      },
      "cop17armenia",
    );
    expect(raw?.text).toContain("COP17 opens in Armenia");
    expect(raw?.imageUrls[0]).toContain("scontent.cdninstagram.com");
    expect(raw?.url).toBe("https://www.instagram.com/p/ABC/");
  });

  it("parses photo and caption from Instagram's public embed payload", () => {
    const html = readFileSync(
      resolve(dirname(fileURLToPath(import.meta.url)), "__fixtures__/instagram-embed.html"),
      "utf8",
    );
    const items = parseInstagramEmbed(html, "cop17armenia");
    expect(items).toHaveLength(1);
    expect(items[0]?.text).toContain("Hello COP17");
    expect(items[0]?.imageUrls).toEqual([
      "https://cdn.example/p.jpg",
      "https://cdn.example/p2.jpg",
      "https://cdn.example/p3.jpg",
    ]);
    expect(items[0]?.mediaItems).toEqual([
      { kind: "photo", url: "https://cdn.example/p.jpg" },
      { kind: "photo", url: "https://cdn.example/p2.jpg" },
      { kind: "photo", url: "https://cdn.example/p3.jpg" },
    ]);
    expect(items[0]?.url).toBe("https://www.instagram.com/p/AbCdefgh/");
  });

  it("turns Graph API carousel children into one album", () => {
    const raw = mediaToRawContent(
      {
        id: "carousel-1",
        caption: "Album",
        media_type: "CAROUSEL_ALBUM",
        permalink: "https://www.instagram.com/p/CAR/",
        children: {
          data: [
            { media_url: "https://scontent.cdninstagram.com/1.jpg", media_type: "IMAGE" },
            { media_url: "https://scontent.cdninstagram.com/2.jpg", media_type: "IMAGE" },
            { media_url: "https://scontent.cdninstagram.com/clip.mp4", media_type: "VIDEO" },
          ],
        },
      },
      "cop17armenia",
    );
    expect(raw?.mediaItems).toEqual([
      { kind: "photo", url: "https://scontent.cdninstagram.com/1.jpg" },
      { kind: "photo", url: "https://scontent.cdninstagram.com/2.jpg" },
      { kind: "video", url: "https://scontent.cdninstagram.com/clip.mp4" },
    ]);
  });

  it("turns Graph API video media into a reel", () => {
    const raw = mediaToRawContent(
      {
        id: "video-1",
        caption: "Watch this",
        media_type: "VIDEO",
        media_url: "https://scontent.cdninstagram.com/reel.mp4",
        thumbnail_url: "https://scontent.cdninstagram.com/thumb.jpg",
        permalink: "https://www.instagram.com/reel/XYZ/",
      },
      "cop17armenia",
    );
    expect(raw?.mediaItems).toEqual([{ kind: "video", url: "https://scontent.cdninstagram.com/reel.mp4" }]);
    expect(raw?.imageUrls).toEqual(["https://scontent.cdninstagram.com/thumb.jpg"]);
  });

  it("parses reel video_url from a post embed payload", () => {
    const html = readFileSync(
      resolve(dirname(fileURLToPath(import.meta.url)), "__fixtures__/instagram-embed-reel.html"),
      "utf8",
    );
    const items = parseInstagramEmbed(html, "cop17armenia");
    expect(items).toHaveLength(1);
    expect(items[0]?.mediaItems).toEqual([{ kind: "video", url: "https://cdn.example/reel.mp4" }]);
    expect(items[0]?.url).toBe("https://www.instagram.com/reel/ReelCode/");
  });

  it("maps a public profile-feed reel, photo, and carousel", () => {
    const reel = feedItemToRawContent(
      {
        pk: "99",
        code: "ReelCode",
        media_type: 2,
        product_type: "clips",
        taken_at: 1750000000,
        caption: { text: "Reel caption" },
        original_width: 1080,
        original_height: 1920,
        video_duration: 12.5,
        image_versions2: { candidates: [{ url: "https://cdn.example/thumb.jpg", width: 640 }] },
        video_versions: [
          { url: "https://cdn.example/small.mp4", width: 480 },
          { url: "https://cdn.example/reel.mp4", width: 1080 },
        ],
      },
      "cop17armenia",
    );
    expect(reel?.url).toBe("https://www.instagram.com/reel/ReelCode/");
    expect(reel?.mediaItems?.[0]).toMatchObject({
      kind: "video",
      url: "https://cdn.example/reel.mp4",
      width: 1080,
      height: 1920,
      duration: 12.5,
      thumbnailUrl: "https://cdn.example/thumb.jpg",
    });

    const photo = feedItemToRawContent(
      {
        pk: "100",
        code: "PhotoCode",
        media_type: 1,
        product_type: "feed",
        caption: { text: "Single photo" },
        image_versions2: {
          candidates: [
            { url: "https://cdn.example/small.jpg", width: 320 },
            { url: "https://cdn.example/large.jpg", width: 1080 },
          ],
        },
      },
      "cop17armenia",
    );
    expect(photo?.url).toBe("https://www.instagram.com/p/PhotoCode/");
    expect(photo?.mediaItems).toEqual([{ kind: "photo", url: "https://cdn.example/large.jpg" }]);

    const album = feedItemToRawContent(
      {
        pk: "101",
        code: "AlbumCode",
        media_type: 8,
        product_type: "carousel_container",
        caption: { text: "Album" },
        carousel_media: [
          { media_type: 1, image_versions2: { candidates: [{ url: "https://cdn.example/a.jpg", width: 1080 }] } },
          { media_type: 1, image_versions2: { candidates: [{ url: "https://cdn.example/b.jpg", width: 1080 }] } },
          {
            media_type: 2,
            video_versions: [{ url: "https://cdn.example/c.mp4", width: 1080 }],
            image_versions2: { candidates: [{ url: "https://cdn.example/c.jpg", width: 1080 }] },
          },
        ],
      },
      "cop17armenia",
    );
    expect(album?.mediaItems?.map((item) => ({ kind: item.kind, url: item.url }))).toEqual([
      { kind: "photo", url: "https://cdn.example/a.jpg" },
      { kind: "photo", url: "https://cdn.example/b.jpg" },
      { kind: "video", url: "https://cdn.example/c.mp4" },
    ]);
  });

  it("picks the 1080p DASH rendition and audio track from Instagram's manifest", () => {
    const parsed = parseInstagramDashManifest(`
      <MPD>
        <AdaptationSet contentType="video">
          <Representation bandwidth="100" mimeType="video/mp4" width="720" height="1280"><BaseURL>https://cdn.example/720.mp4</BaseURL></Representation>
          <Representation bandwidth="200" mimeType="video/mp4" width="1080" height="1920"><BaseURL>https://cdn.example/1080.mp4</BaseURL></Representation>
        </AdaptationSet>
        <AdaptationSet contentType="audio">
          <Representation bandwidth="80" mimeType="audio/mp4"><BaseURL>https://cdn.example/audio.m4a</BaseURL></Representation>
        </AdaptationSet>
      </MPD>
    `);
    expect(parsed).toEqual({
      videoUrl: "https://cdn.example/1080.mp4",
      audioUrl: "https://cdn.example/audio.m4a",
      width: 1080,
      height: 1920,
      bandwidth: 200,
    });
  });
});
