# Telegram Auto Publisher

SaaS-style platform for **one Telegram bot → many Telegram channels**, each with independent sources, schedules, and publishing rules.

```text
User
 ├── Telegram Channel A  → Website / RSS / LinkedIn / Facebook sources
 ├── Telegram Channel B  → its own sources and rules
 └── Telegram Channel C  → …
```

The same bot can administer every connected channel. A source always belongs to exactly one channel. A post always belongs to exactly one source and one channel. Publish jobs always send to `post.channel.telegramChatId` — never to a global default channel.

## Project structure

```text
publisher/
  apps/
    web/                 Next.js dashboard
    api/                 Express + TypeScript REST API
    worker/              BullMQ workers (fetch → process → publish)
  packages/
    database/            Prisma schema, migrations, seed
    shared/              Enums, DTOs, errors
    config/              Environment validation
    telegram/            Bot API client + HTML/Markdown escaping
    source-adapters/     Extensible adapters (Website, RSS, LinkedIn, Facebook, Other)
    posting/             Normalize, dedupe, format, images, retry
  docker-compose.yml
  .env.example
```

## Prerequisites

- Node.js 20+
- npm 10+
- Docker (for Postgres, Redis, or the full stack)
- A Telegram bot token from [@BotFather](https://t.me/BotFather)

## Environment variables

```bash
cd publisher
cp .env.example .env
```

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection string for BullMQ |
| `TELEGRAM_BOT_TOKEN` | BotFather token (never commit this) |
| `INSTAGRAM_ACCESS_TOKEN` | Optional Instagram Graph API token |
| `INSTAGRAM_BUSINESS_ACCOUNT_ID` | Optional Instagram professional account id |
| `JWT_SECRET` | At least 16 characters |
| `APP_URL` | Dashboard origin, e.g. `http://localhost:3000` |
| `API_URL` | API origin, e.g. `http://localhost:4000` |
| `API_PORT` | API listen port (default `4000`) |

OAuth/social login is not in the MVP. Auth is email/password with an httpOnly JWT cookie (Bearer tokens also work so OAuth can be added later without changing channel ownership).

## Create the Telegram bot

1. Open [@BotFather](https://t.me/BotFather) and send `/newbot`.
2. Copy the token into `TELEGRAM_BOT_TOKEN`.
3. The bot must be an **administrator** of each channel it publishes to.

## Add the bot as a channel administrator

1. In Telegram, open the target **channel**.
2. Channel → Administrators → Add administrator.
3. Search for your bot and add it.
4. Enable **Post messages**.
5. In the dashboard, create the channel with `@username` or the numeric chat id, then click **Verify connection**.

The API calls `getChat` + `getChatMember` and stores the numeric `telegramChatId` on that channel row only.

## Instagram sources

Instagram does not expose a public post feed you can scrape. Add a profile URL such as `https://www.instagram.com/cop17armenia/` and the worker publishes each post's **photo + caption** after the Graph API (or an RSS feed) returns media.

1. Convert `@cop17armenia` to an Instagram **Business or Creator** account if it is not already.
2. Create a Meta app with Instagram Graph API access.
3. Put a long-lived token in `.env`:

```text
INSTAGRAM_ACCESS_TOKEN=
INSTAGRAM_BUSINESS_ACCOUNT_ID=
```

`INSTAGRAM_BUSINESS_ACCOUNT_ID` is the professional Instagram account id that owns the token. The target profile is then read with `business_discovery`.

Alternatively paste an RSS feed of the profile (rss.app, a self-hosted RSSHub route, etc.). Direct `instagram.com` HTML scraping is not supported.

## Run with Docker

```bash
cd publisher
cp .env.example .env
# set TELEGRAM_BOT_TOKEN and JWT_SECRET in .env
docker compose up --build
```

This starts PostgreSQL, Redis, API (`:4000`), worker, and web (`:3000`).

On first boot the API runs `prisma migrate deploy`. Seed demo data:

```bash
docker compose exec api npm run db:seed
```

Demo login: `demo@example.com` / `demo1234`.

## Run locally (Docker only for Postgres + Redis)

```bash
cd publisher
docker compose up postgres redis -d
cp .env.example .env
npm install
npm run db:generate
npm run db:migrate:deploy
npm run db:seed
npm run dev
```

That starts:

- API: http://localhost:4000
- Web: http://localhost:3000
- Worker: background fetch/process/publish

Individual processes:

```bash
npm run dev:api
npm run dev:worker
npm run dev:web
```

## Database migrations

Schema lives in `packages/database/prisma/schema.prisma`.

```bash
npm run db:generate          # Prisma Client
npm run db:migrate           # interactive migrate during development
npm run db:migrate:deploy    # apply committed migrations
npm run db:seed              # demo user + two isolated channels
npm run db:studio            # Prisma Studio
```

The initial migration is `packages/database/prisma/migrations/20260819000000_init`.

Unique constraints used for duplicate detection:

- `(sourceId, externalId)`
- `(channelId, originalUrl)` — canonicalized, tracking params stripped
- `(channelId, contentHash)`

Duplicates are **per channel**. The same article may be published to Channel A and Channel B independently.

## How to run tests

```bash
cd publisher
npm test
```

Coverage includes:

- Authentication validation
- Channel isolation (A cannot publish as B; A settings do not format B)
- RSS adapter parsing
- LinkedIn adapter refusing HTML scraping
- Telegram HTML/Markdown escaping
- Duplicate hashing
- Retry policy (permission errors are not retried)

## MVP pipeline

```text
Login → Create channel → Add bot as admin → Verify
  → Add Website/RSS source → Worker fetches
  → Normalize → Dedupe → Format → Queue → Telegram publish
  → Store telegramMessageId → Dashboard
```

## Source adapters

| Type | MVP behavior |
| --- | --- |
| `WEBSITE` | HTTP fetch + HTML parse; uses RSS autodiscovery when present |
| `RSS` | RSS/Atom parse |
| `INSTAGRAM` | **Not scraped.** Uses Instagram Graph API (`INSTAGRAM_ACCESS_TOKEN` + `INSTAGRAM_BUSINESS_ACCOUNT_ID`) or an RSS feed. Publishes each post's photo and caption. |
| `LINKEDIN` | **Not scraped.** Accepts an RSS feed (RSSHub, rss.app). Official API can be plugged into this adapter later. |
| `FACEBOOK` | **Not scraped.** Accepts a permitted RSS feed. Graph API tokens belong in `source.config` later. |
| `OTHER` | Delegates to website or RSS based on the URL |

Register a new adapter with `registerAdapter()` in `@publisher/source-adapters`. The worker never switches on source type.

## Known limitations

- LinkedIn, Facebook and Instagram public pages are **not** scraped. Use official APIs or an RSS feed.
- `ALL_IMAGES` currently still publishes the first prepared photo; `sendMediaGroup` exists on the Telegram client for a later change.
- AI summarization/translation/hashtag generation is architected (process step is independent of adapters) but not enabled.
- Channel connection requires a real bot token and that the bot is already an admin.
- Image processing uses `sharp`; SVG/logo URLs are skipped.
- Demo seed channels are **not** connected to Telegram until you verify a real chat.

## Recommended next steps

1. LinkedIn official API adapter (`source.config`: client id/secret, org URN).
2. Facebook Graph API adapter (page access token).
3. Telegram media groups for `ALL_IMAGES`.
4. Optional AI rewrite/summarize/translate hook in `content-process`.
5. Per-channel posting templates and analytics.
6. OAuth (Google/GitHub) using the same `User` model.

## Security model

- Passwords hashed with bcrypt.
- JWT in httpOnly `SameSite=Lax` cookie; `Authorization: Bearer` also accepted.
- Every query scopes by `channel.userId` from the token, never from the request body.
- CORS locked to `APP_URL`; mutating requests without that origin are rejected.
- Rate limits on auth and API.
- Secrets only via environment variables.
