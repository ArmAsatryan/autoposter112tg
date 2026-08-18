import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const email = process.env.SEED_USER_EMAIL ?? "demo@example.com";
  const password = process.env.SEED_USER_PASSWORD ?? "demo1234";
  const name = process.env.SEED_USER_NAME ?? "Demo Operator";
  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.upsert({
    where: { email },
    update: { name, passwordHash },
    create: { email, name, passwordHash },
  });

  const channelA = await prisma.telegramChannel.upsert({
    where: {
      userId_telegramChatId: { userId: user.id, telegramChatId: "@demo_channel_a" },
    },
    update: {},
    create: {
      userId: user.id,
      telegramChatId: "@demo_channel_a",
      title: "Tech News",
      username: "demo_channel_a",
      description: "Demo channel A. Connect a real Telegram chat to publish.",
      isActive: true,
      isConnected: false,
      settings: {
        create: {
          postingEnabled: true,
          postingFrequencyMinutes: 15,
          maxPostsPerDay: 10,
          autoPublish: true,
          includeImages: true,
          hashtags: ["AI", "Technology"],
        },
      },
      sources: {
        create: [
          {
            type: "RSS",
            name: "Hacker News Newest",
            url: "https://hnrss.org/newest",
            fetchIntervalMinutes: 15,
          },
          {
            type: "WEBSITE",
            name: "Example News",
            url: "https://example.com",
            fetchIntervalMinutes: 60,
            isActive: false,
          },
        ],
      },
    },
  });

  const channelB = await prisma.telegramChannel.upsert({
    where: {
      userId_telegramChatId: { userId: user.id, telegramChatId: "@demo_channel_b" },
    },
    update: {},
    create: {
      userId: user.id,
      telegramChatId: "@demo_channel_b",
      title: "Company Updates",
      username: "demo_channel_b",
      description: "Demo channel B with independent sources and rules.",
      isActive: true,
      isConnected: false,
      settings: {
        create: {
          postingEnabled: true,
          postingFrequencyMinutes: 60,
          maxPostsPerDay: 3,
          autoPublish: true,
          includeImages: false,
          hashtags: ["Updates"],
        },
      },
      sources: {
        create: [
          {
            type: "RSS",
            name: "Hacker News Front Page",
            url: "https://hnrss.org/frontpage",
            fetchIntervalMinutes: 30,
          },
        ],
      },
    },
  });

  console.log(`Seeded user ${user.email}`);
  console.log(`  Channel A: ${channelA.title} (${channelA.id})`);
  console.log(`  Channel B: ${channelB.title} (${channelB.id})`);
  console.log("Login with the seed email/password from .env.example.");
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
