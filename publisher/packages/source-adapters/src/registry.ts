import { AppError } from "@publisher/shared";
import type { SourceRecord } from "@publisher/shared";
import { FacebookAdapter } from "./adapters/facebook.js";
import { InstagramAdapter } from "./adapters/instagram.js";
import { LinkedInAdapter } from "./adapters/linkedin.js";
import { OtherAdapter } from "./adapters/other.js";
import { RssAdapter } from "./adapters/rss.js";
import { WebsiteAdapter } from "./adapters/website.js";
import type { SourceAdapter } from "./types.js";

const adapters: SourceAdapter[] = [
  new WebsiteAdapter(),
  new RssAdapter(),
  new LinkedInAdapter(),
  new FacebookAdapter(),
  new InstagramAdapter(),
  new OtherAdapter(),
];

export function getAdapter(source: Pick<SourceRecord, "type" | "url">): SourceAdapter {
  const adapter = adapters.find((candidate) => candidate.canHandle(source));
  if (!adapter) {
    throw new AppError({
      code: "SOURCE_INVALID",
      message: `No adapter registered for source type ${source.type}`,
      retryable: false,
    });
  }
  return adapter;
}

export function listAdapters(): SourceAdapter[] {
  return [...adapters];
}

export function registerAdapter(adapter: SourceAdapter): void {
  adapters.push(adapter);
}
