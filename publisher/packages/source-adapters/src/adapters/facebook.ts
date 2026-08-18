import { AppError } from "@publisher/shared";
import type { RawContent, SourceRecord, ValidationResult } from "@publisher/shared";
import { isFeedUrl, isHttpUrl } from "../normalize.js";
import { defaultNormalize } from "../normalize.js";
import { RssAdapter } from "./rss.js";
import type { SourceAdapter } from "../types.js";

const rss = new RssAdapter();

/**
 * Facebook Page content requires Graph API tokens. MVP accepts an RSS URL if
 * the operator already has a permitted feed. Official Page tokens belong in
 * source.config (pageId, accessToken) when that integration is enabled.
 */
export class FacebookAdapter implements SourceAdapter {
  readonly type = "FACEBOOK" as const;

  canHandle(source: Pick<SourceRecord, "type">): boolean {
    return source.type === "FACEBOOK";
  }

  async validate(source: Pick<SourceRecord, "type" | "url" | "name" | "config">): Promise<ValidationResult> {
    if (!isHttpUrl(source.url)) {
      return { ok: false, type: "FACEBOOK", message: "Enter a valid URL" };
    }

    if (canUseRss(source)) {
      const result = await rss.validate({ ...source, type: "RSS" });
      return { ...result, type: "FACEBOOK", warnings: ["Using an RSS feed as the Facebook source."] };
    }

    return {
      ok: false,
      type: "FACEBOOK",
      message:
        "Facebook pages require the Graph API or a permitted RSS feed. Direct scraping is not supported.",
    };
  }

  async fetch(source: SourceRecord): Promise<RawContent[]> {
    if (canUseRss(source)) {
      return rss.fetch({ ...source, type: "RSS" });
    }
    throw new AppError({
      code: "SOURCE_NOT_CONFIGURED",
      message:
        "Facebook adapter requires a permitted RSS feed or Graph API credentials (page access token).",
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
