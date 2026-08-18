# Firebird Telegram daily poster

Publishes one message a day to [@firebirdai](https://t.me/firebirdai) from:

- [firebird.ai newsroom](https://www.firebird.ai/newsroom.html)
- [Firebird LinkedIn posts](https://www.linkedin.com/company/fire-bird-ai/posts/?feedView=all), when an RSS URL is configured
- a rotating Firebird highlight if there is no new article that day

The job runs at 10:00 Armenia time (06:00 UTC).

## One-time Telegram setup

1. Open [@BotFather](https://t.me/BotFather), send `/newbot`, and copy the token.
2. Open [@firebirdai](https://t.me/firebirdai) as a channel admin.
3. Add the bot as an administrator with permission to post messages.
4. Copy `env.example` to `.env` and paste the token:

```bash
cd telegram
cp env.example .env
```

`TELEGRAM_CHANNEL` can stay `@firebirdai`.

## LinkedIn

LinkedIn company posts are behind a login, so the poster cannot read that page directly. Create an RSS feed of the company posts (rss.app, a self-hosted [RSSHub](https://docs.rsshub.app/routes/social-media#linkedin) `/linkedin/company/fire-bird-ai/posts` route, or similar) and set `LINKEDIN_RSS_URL`. Until that is set, the daily post still goes out from firebird.ai.

## Run locally

```bash
cd telegram
npm install
npm run post:dry
```

Dry-run prints the message and does not call Telegram. To publish:

```bash
npm run post
```

News photos from firebird.ai are downloaded, resized to Telegram’s 10 MB photo limit, and uploaded with the caption. If an image is missing or unusable, the bot still sends the text.

On the first live run, recent news from the last 14 days is eligible (currently the 8 August 2026 factory opening). To mark everything already on the site as posted and only send future items:

```bash
npm run seed
```

## GitHub Actions

The workflow is enabled on [ArmAsatryan/autoposter112tg](https://github.com/ArmAsatryan/autoposter112tg/actions). It posts every day at 10:00 Armenia time (06:00 UTC) and can also be run from the Actions tab.

Required repository secret:

| Secret | Value |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | BotFather token |
| `TELEGRAM_CHANNEL` | `@firebirdai` (optional; this is the default) |
| `LINKEDIN_RSS_URL` | LinkedIn RSS feed URL (optional) |

The workflow commits `telegram/data/posted.json` after each live post so the same article is not sent twice.
