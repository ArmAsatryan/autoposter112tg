import { config, requireTelegramToken } from "./config.js";
import { composeCaption, composeMessage } from "./compose.js";
import { titlesOverlap } from "./html.js";
import { prepareTelegramPhoto } from "./image.js";
import { loadHighlightForToday } from "./sources/highlights.js";
import { loadWebsiteCandidates } from "./sources/firebird.js";
import { loadLinkedInCandidates } from "./sources/linkedin.js";
import { loadPostedIds, savePostedIds } from "./state.js";
import { sendTelegramPost, assertBotCanPost } from "./telegram.js";
import type { Candidate } from "./types.js";

const SOURCE_ORDER: Record<Candidate["source"], number> = {
  website: 0,
  linkedin: 1,
  highlight: 2,
};

async function main(): Promise<void> {
  const token = requireTelegramToken();
  if (token) {
    await assertBotCanPost(token, config.telegramChannel);
  }
  const posted = loadPostedIds();
  const website = await loadSource("website", loadWebsiteCandidates);
  const linkedin = await loadSource("linkedin", loadLinkedInCandidates);
  const news = dedupeCandidates([...website, ...linkedin]);

  if (config.seed) {
    for (const candidate of news) {
      posted.add(candidate.id);
    }
    savePostedIds(posted);
    console.log(`Seeded ${news.length} existing items. Future runs will only post new content.`);
    return;
  }

  const selected = selectDailyPost(news, posted) ?? loadHighlightForToday();
  const message = composeMessage(selected);

  console.log(`[${selected.source}] ${selected.title}`);
  console.log(selected.url);
  if (selected.imageUrl) {
    console.log(selected.imageUrl);
  }

  if (config.dryRun) {
    console.log("\n--- dry run, nothing sent ---\n");
    console.log(message.text);
    return;
  }

  const photo = selected.imageUrl
    ? await prepareTelegramPhoto(selected.imageUrl).catch((error: unknown) => {
        console.warn(`Could not prepare photo: ${String(error)}`);
        return undefined;
      })
    : undefined;

  if (selected.imageUrl && !photo) {
    console.warn("No usable photo after processing; sending text only.");
  }

  await sendTelegramPost({
    token,
    chatId: config.telegramChannel,
    text: message.text,
    caption: composeCaption(selected),
    photo,
  });

  posted.add(selected.id);
  savePostedIds(posted);
  console.log(`Posted to ${config.telegramChannel}`);
}

async function loadSource(
  label: string,
  loader: () => Promise<Candidate[]>,
): Promise<Candidate[]> {
  try {
    const items = await loader();
    console.log(`Loaded ${items.length} ${label} item(s).`);
    return items;
  } catch (error) {
    console.warn(`Failed to load ${label}: ${String(error)}`);
    return [];
  }
}

function dedupeCandidates(candidates: Candidate[]): Candidate[] {
  const unique: Candidate[] = [];

  for (const candidate of candidates) {
    const duplicate = unique.find(
      (existing) =>
        existing.url === candidate.url || titlesOverlap(existing.title, candidate.title),
    );
    if (duplicate) {
      continue;
    }
    unique.push(candidate);
  }

  return unique;
}

function selectDailyPost(candidates: Candidate[], posted: Set<string>): Candidate | undefined {
  const cutoff = Date.now() - config.recentWindowDays * 86_400_000;

  return [...candidates]
    .filter((candidate) => config.force || !posted.has(candidate.id))
    .filter((candidate) => {
      if (config.backfill) {
        return true;
      }
      if (!candidate.publishedAt) {
        return false;
      }
      return candidate.publishedAt.getTime() >= cutoff;
    })
    .sort(compareCandidates)[0];
}

function compareCandidates(left: Candidate, right: Candidate): number {
  const leftTime = left.publishedAt?.getTime() ?? 0;
  const rightTime = right.publishedAt?.getTime() ?? 0;
  if (rightTime !== leftTime) {
    return rightTime - leftTime;
  }

  return SOURCE_ORDER[left.source] - SOURCE_ORDER[right.source];
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
