import { describe, expect, it } from "vitest";
import { UnauthorizedError, ForbiddenError } from "@publisher/shared";
import { loginSchema, registerSchema } from "../modules/auth/auth.service.js";
import { createChannelSchema } from "../modules/channels/channels.service.js";
import { assertPostCannotTargetOtherChannel } from "../modules/posts/posts.service.js";

describe("authentication validation", () => {
  it("rejects short passwords", () => {
    expect(() => registerSchema.parse({ email: "a@b.com", password: "short", name: "A" })).toThrow();
  });

  it("normalizes emails", () => {
    const parsed = loginSchema.parse({ email: " Demo@Example.com ", password: "secret123" });
    expect(parsed.email).toBe("demo@example.com");
  });
});

describe("channel isolation", () => {
  it("requires a Telegram chat id per channel", () => {
    expect(() => createChannelSchema.parse({ title: "A" })).toThrow();
    const created = createChannelSchema.parse({ title: "Tech News", telegramChatId: "@channel_a" });
    expect(created.telegramChatId).toBe("@channel_a");
  });

  it("never allows a post from channel A to target channel B", async () => {
    await expect(assertPostCannotTargetOtherChannel("channel-a", "channel-b")).rejects.toThrow();
  });

  it("keeps auth errors distinct from cross-channel forbidden access", () => {
    expect(new UnauthorizedError().status).toBe(401);
    expect(new ForbiddenError().status).toBe(403);
    expect(new ForbiddenError().code).toBe("FORBIDDEN");
  });
});
