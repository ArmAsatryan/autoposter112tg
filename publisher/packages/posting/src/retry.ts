import { PERMANENT_ERROR_CODES, type ErrorCode } from "@publisher/shared";

export function backoffMs(attempt: number, baseMs = 5_000, maxMs = 15 * 60_000): number {
  const exp = Math.min(maxMs, baseMs * 2 ** Math.max(0, attempt - 1));
  const jitter = Math.floor(Math.random() * 500);
  return exp + jitter;
}

export function shouldRetry(errorCode: string | undefined, attempt: number, maxAttempts = 5): boolean {
  if (attempt >= maxAttempts) {
    return false;
  }
  if (errorCode && PERMANENT_ERROR_CODES.has(errorCode as ErrorCode)) {
    return false;
  }
  return true;
}

export function postingFrequencyDelayMs(
  lastPublishedAt: Date | null | undefined,
  frequencyMinutes: number,
  now = Date.now(),
): number {
  if (!lastPublishedAt || frequencyMinutes <= 0) {
    return 0;
  }
  const minInterval = frequencyMinutes * 60_000;
  return Math.max(0, minInterval - (now - lastPublishedAt.getTime()));
}

export function startOfDayInTimezone(now: Date, timezone: string): Date {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const year = Number(parts.find((part) => part.type === "year")?.value);
    const month = Number(parts.find((part) => part.type === "month")?.value);
    const day = Number(parts.find((part) => part.type === "day")?.value);
    const utcGuess = Date.UTC(year, month - 1, day);
    const offset = tzOffsetMs(utcGuess, timezone);
    return new Date(utcGuess - offset);
  } catch {
    const copy = new Date(now);
    copy.setUTCHours(0, 0, 0, 0);
    return copy;
  }
}

function tzOffsetMs(utcTime: number, timezone: string): number {
  const locale = new Date(utcTime).toLocaleString("en-US", { timeZone: timezone });
  return new Date(locale).getTime() - utcTime;
}
