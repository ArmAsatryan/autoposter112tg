import type { RawContent, SourceRecord, ValidationResult } from "@publisher/shared";
import { isFeedUrl, isHttpUrl } from "../normalize.js";
import { defaultNormalize } from "../normalize.js";
import { RssAdapter } from "./rss.js";
import { WebsiteAdapter } from "./website.js";
import type { SourceAdapter } from "../types.js";

const rss = new RssAdapter();
const website = new WebsiteAdapter();

export class OtherAdapter implements SourceAdapter {
  readonly type = "OTHER" as const;

  canHandle(source: Pick<SourceRecord, "type">): boolean {
    return source.type === "OTHER";
  }

  async validate(source: Pick<SourceRecord, "type" | "url" | "name" | "config">): Promise<ValidationResult> {
    if (!isHttpUrl(source.url)) {
      return { ok: false, type: "OTHER", message: "Enter a valid public URL" };
    }

    const result = isFeedUrl(source.url)
      ? await rss.validate({ ...source, type: "RSS" })
      : await website.validate({ ...source, type: "WEBSITE" });

    return { ...result, type: "OTHER" };
  }

  async fetch(source: SourceRecord): Promise<RawContent[]> {
    if (isFeedUrl(source.url)) {
      return rss.fetch({ ...source, type: "RSS" });
    }
    return website.fetch({ ...source, type: "WEBSITE" });
  }

  normalize = defaultNormalize;
}
