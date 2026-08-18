export const SOURCE_TYPES = ["WEBSITE", "RSS", "LINKEDIN", "FACEBOOK", "INSTAGRAM", "OTHER"] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const POST_STATUSES = [
  "DISCOVERED",
  "PROCESSED",
  "QUEUED",
  "PUBLISHED",
  "FAILED",
  "SKIPPED",
] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export const IMAGE_STRATEGIES = ["FIRST_IMAGE", "BEST_IMAGE", "ALL_IMAGES", "NO_IMAGE"] as const;
export type ImageStrategy = (typeof IMAGE_STRATEGIES)[number];

export const POST_FORMATS = ["HTML", "MARKDOWN_V2"] as const;
export type PostFormat = (typeof POST_FORMATS)[number];

export const ERROR_CODES = [
  "SOURCE_FETCH_FAILED",
  "SOURCE_INVALID",
  "SOURCE_NOT_CONFIGURED",
  "IMAGE_DOWNLOAD_FAILED",
  "DUPLICATE_CONTENT",
  "VALIDATION_FAILED",
  "TELEGRAM_PERMISSION_ERROR",
  "TELEGRAM_RATE_LIMIT",
  "TELEGRAM_SEND_FAILED",
  "CHANNEL_PAUSED",
  "CHANNEL_DAILY_LIMIT",
  "CHANNEL_FREQUENCY",
  "AUTH_REQUIRED",
  "FORBIDDEN",
  "NOT_FOUND",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const JOB_NAMES = {
  sourceFetch: "source-fetch",
  contentProcess: "content-process",
  duplicateCheck: "duplicate-check",
  postQueue: "post-queue",
  telegramPublish: "telegram-publish",
  retryFailedPost: "retry-failed-post",
  scheduler: "scheduler",
} as const;

export type JobName = (typeof JOB_NAMES)[keyof typeof JOB_NAMES];

export const PERMANENT_ERROR_CODES: ReadonlySet<ErrorCode> = new Set([
  "SOURCE_INVALID",
  "SOURCE_NOT_CONFIGURED",
  "DUPLICATE_CONTENT",
  "VALIDATION_FAILED",
  "TELEGRAM_PERMISSION_ERROR",
  "CHANNEL_PAUSED",
]);
