import { escapeHtml, truncate } from "./html.js";
import type { Candidate } from "./types.js";

const SOURCE_LABEL: Record<Candidate["source"], string> = {
  website: "firebird.ai",
  linkedin: "LinkedIn",
  highlight: "firebird.ai",
};

export function composeMessage(candidate: Candidate): { text: string; photoUrl?: string } {
  const title = escapeHtml(candidate.title);
  const summary = escapeHtml(candidate.summary);
  const url = escapeHtml(candidate.url);
  const source = SOURCE_LABEL[candidate.source];
  const text = [
    `<b>${title}</b>`,
    "",
    summary,
    "",
    `<a href="${url}">Read more</a> · ${source}`,
    "",
    "#Firebird #AIInfrastructure #Armenia",
  ].join("\n");

  return {
    text,
    photoUrl: candidate.imageUrl,
  };
}

export function composeCaption(candidate: Candidate): string {
  const title = escapeHtml(candidate.title);
  const url = escapeHtml(candidate.url);
  const hashtags = "#Firebird #AIInfrastructure #Armenia";
  const reserved = `<b>${title}</b>\n\n\n\n<a href="${url}">Read more</a>\n\n${hashtags}`.length;
  const summary = escapeHtml(truncate(candidate.summary, Math.max(120, 1000 - reserved)));
  return `<b>${title}</b>\n\n${summary}\n\n<a href="${url}">Read more</a>\n\n${hashtags}`;
}
