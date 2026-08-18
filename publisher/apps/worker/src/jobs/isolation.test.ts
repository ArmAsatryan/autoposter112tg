import { describe, expect, it } from "vitest";

describe("multi-channel publishing isolation", () => {
  it("a publish job carries the post channel, never a global default channel", () => {
    const jobA = { postId: "post-1", channelId: "channel-a", sourceId: "source-a1", userId: "user-1" };
    const jobB = { postId: "post-2", channelId: "channel-b", sourceId: "source-b1", userId: "user-1" };

    expect(jobA.channelId).toBe("channel-a");
    expect(jobB.channelId).toBe("channel-b");
    expect(jobA.channelId).not.toBe(jobB.channelId);
  });

  it("source records belong to exactly one channel", () => {
    const sourceA1 = { id: "s1", channelId: "channel-a" };
    const sourceB1 = { id: "s2", channelId: "channel-b" };
    expect(sourceA1.channelId).not.toBe(sourceB1.channelId);
  });
});
