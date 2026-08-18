import type { ImageStrategy, PostFormat, PostStatus, SourceType } from "./enums.js";

export type MediaKind = "photo" | "video";

export type MediaItem = {
  kind: MediaKind;
  url: string;
  width?: number;
  height?: number;
  duration?: number;
  thumbnailUrl?: string;
  dashVideoUrl?: string;
  dashAudioUrl?: string;
};

export type RawContent = {
  externalId: string;
  title?: string;
  text?: string;
  html?: string;
  url: string;
  imageUrls?: string[];
  mediaItems?: MediaItem[];
  author?: string;
  publishedAt?: Date;
  metadata?: Record<string, unknown>;
};

export type NormalizedContent = {
  externalId: string;
  sourceId: string;
  title?: string;
  text: string;
  url: string;
  imageUrls: string[];
  mediaItems?: MediaItem[];
  author?: string;
  publishedAt?: Date;
  metadata?: Record<string, unknown>;
};

export type ValidationResult = {
  ok: boolean;
  name?: string;
  type: SourceType;
  message?: string;
  lastPublishedTitle?: string;
  imageSupport?: boolean;
  warnings?: string[];
};

export type SourceRecord = {
  id: string;
  channelId: string;
  type: SourceType;
  name: string;
  url: string;
  isActive: boolean;
  fetchIntervalMinutes: number;
  config?: Record<string, unknown> | null;
};

export type ChannelSettingsRecord = {
  channelId: string;
  postingEnabled: boolean;
  postingFrequencyMinutes: number;
  defaultPostFormat: PostFormat;
  maxPostsPerDay: number;
  duplicateDetectionEnabled: boolean;
  includeImages: boolean;
  includeSourceLink: boolean;
  includeTitle: boolean;
  includeSummary: boolean;
  autoPublish: boolean;
  language: string;
  timezone: string;
  imageStrategy: ImageStrategy;
  customFooter: string | null;
  hashtags: string[];
  maxPostLength: number;
};

export type FormattedTelegramPost = {
  text: string;
  caption: string;
  parseMode: "HTML" | "MarkdownV2";
  imageUrls: string[];
  mediaItems: MediaItem[];
};

export type SourceFetchJobData = {
  sourceId: string;
  channelId: string;
  userId: string;
};

export type ContentProcessJobData = {
  postId: string;
  channelId: string;
  sourceId: string;
  userId: string;
};

export type TelegramPublishJobData = {
  postId: string;
  channelId: string;
  sourceId: string;
  userId: string;
  attempt?: number;
  force?: boolean;
};

export type RetryFailedPostJobData = {
  postId: string;
  channelId: string;
  userId: string;
};

export type LogContext = {
  timestamp?: string;
  userId?: string;
  channelId?: string;
  sourceId?: string;
  postId?: string;
  jobId?: string;
  operation: string;
  status: "started" | "success" | "failed" | "skipped";
  error?: string;
  errorCode?: string;
  [key: string]: unknown;
};

export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};

export type PublicUser = {
  id: string;
  email: string;
  name: string;
  createdAt: string;
};

export type ChannelSummary = {
  id: string;
  title: string;
  username: string | null;
  telegramChatId: string;
  description: string | null;
  isActive: boolean;
  isConnected: boolean;
  sourceCount: number;
  postsToday: number;
  lastPublishedAt: string | null;
  autoPublish: boolean;
  postingEnabled: boolean;
  createdAt: string;
};

export type SourceSummary = {
  id: string;
  channelId: string;
  channelTitle: string;
  type: SourceType;
  name: string;
  url: string;
  isActive: boolean;
  fetchIntervalMinutes: number;
  lastCheckedAt: string | null;
  lastSuccessfulFetchAt: string | null;
  lastError: string | null;
  discoveredCount: number;
  publishedCount: number;
  createdAt: string;
};

export type PostSummary = {
  id: string;
  channelId: string;
  channelTitle: string;
  sourceId: string;
  sourceName: string;
  title: string | null;
  content: string;
  formattedContent: string | null;
  originalUrl: string;
  imageUrl: string | null;
  imageUrls: string[];
  status: PostStatus;
  telegramMessageId: string | null;
  errorMessage: string | null;
  errorCode: string | null;
  publishedAt: string | null;
  createdAt: string;
};

export type DashboardStats = {
  totalChannels: number;
  activeSources: number;
  postsPublishedToday: number;
  postsQueued: number;
  failedPosts: number;
  recentActivity: Array<{
    id: string;
    operation: string;
    status: string;
    channelId: string | null;
    sourceId: string | null;
    postId: string | null;
    error: string | null;
    createdAt: string;
  }>;
};

export type QueueItem = {
  id: string;
  name: string;
  state: string;
  attemptsMade: number;
  timestamp: number;
  failedReason?: string;
  data: Record<string, unknown>;
};
