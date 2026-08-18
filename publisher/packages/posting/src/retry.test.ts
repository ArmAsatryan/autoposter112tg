import { describe, expect, it } from "vitest";
import { postingFrequencyDelayMs } from "./retry.js";

describe("postingFrequencyDelayMs", () => {
  it("returns 0 when nothing has been published yet", () => {
    expect(postingFrequencyDelayMs(null, 15, Date.now())).toBe(0);
  });

  it("returns remaining wait when the last post is within the interval", () => {
    const now = Date.parse("2026-08-19T12:00:00.000Z");
    const last = new Date(now - 5 * 60_000);
    expect(postingFrequencyDelayMs(last, 15, now)).toBe(10 * 60_000);
  });

  it("returns 0 once the interval has elapsed", () => {
    const now = Date.parse("2026-08-19T12:00:00.000Z");
    const last = new Date(now - 20 * 60_000);
    expect(postingFrequencyDelayMs(last, 15, now)).toBe(0);
  });
});
