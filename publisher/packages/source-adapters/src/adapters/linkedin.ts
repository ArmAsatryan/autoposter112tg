import { AppError } from "@publisher/shared";
import type { RawContent, SourceRecord, ValidationResult } from "@publisher/shared";
import { isFeedUrl, isHttpUrl } from "../normalize.js";
import { defaultNormalize } from "../normalize.js";
import { RssAdapter } from "./rss.js";
import type { SourceAdapter } from "../types.js";

const rss = new RssAdapter();

/**
 * LinkedIn company pages are not publicly scrapable in a reliable, ToS-safe way.
 * MVP accepts an RSS URL (RSSHub, rss.app, or similar). Official LinkedIn API
 * credentials can be stored in source.config later without changing the pipeline.
 */
export class LinkedInAdapter implements SourceAdapter {
  readonly type = "LINKEDIN" as const;

  canHandle(source: Pick<SourceRecord, "type">): boolean {
    return source.type === "LINKEDIN";
  }

  async validate(source: Pick<SourceRecord, "type" | "url" | "name" | "config">): Promise<ValidationResult> {
    if (!isHttpUrl(source.url)) {
      return { ok: false, type: "LINKEDIN", message: "Enter a valid URL" };
    }

    if (canUseRss(source)) {
      const result = await rss.validate({ ...source, type: "RSS" });
      return { ...result, type: "LINKEDIN", warnings: ["Using an RSS feed as the LinkedIn source."] };
    }

    return {
      ok: false,
      type: "LINKEDIN",
      message:
        "LinkedIn pages cannot be scraped directly. Provide an RSS feed of the company posts (RSSHub, rss.app) or configure official LinkedIn API credentials later.",
    };
  }

  async fetch(source: SourceRecord): Promise<RawContent[]> {
    if (canUseRss(source)) {
      return rss.fetch({ ...source, type: "RSS" });
    }
    throw new AppError({
      code: "SOURCE_NOT_CONFIGURED",
      message:
        "LinkedIn adapter requires an RSS feed URL or official API credentials. Direct page scraping is not supported.",
      retryable: false,
    });
  }

  normalize = defaultNormalize;
}

function canUseRss(source: Pick<SourceRecord, "url" | "config">): boolean {
  if (isFeedUrl(source.url)) {
    return true;
  }
  const mode = source.config && typeof source.config === "object" ? source.config.mode : undefined;
  return mode === "rss";
}
