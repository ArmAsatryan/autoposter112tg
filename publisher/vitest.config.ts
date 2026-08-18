import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "packages/**/src/**/*.test.ts",
      "apps/**/src/**/*.test.ts",
    ],
    environment: "node",
    restoreMocks: true,
    env: {
      DATABASE_URL: "postgresql://publisher:publisher@localhost:5432/telegram_publisher?schema=public",
      REDIS_URL: "redis://localhost:6379",
      JWT_SECRET: "test-secret-at-least-16-chars",
      APP_URL: "http://localhost:3000",
      API_URL: "http://localhost:4000",
    },
  },
});
