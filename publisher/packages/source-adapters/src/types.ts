import type { NormalizedContent, RawContent, SourceRecord, ValidationResult } from "@publisher/shared";

export interface SourceAdapter {
  readonly type: SourceRecord["type"];

  canHandle(source: Pick<SourceRecord, "type" | "url">): boolean;

  validate(source: Pick<SourceRecord, "type" | "url" | "name" | "config">): Promise<ValidationResult>;

  fetch(source: SourceRecord): Promise<RawContent[]>;

  normalize(source: SourceRecord, content: RawContent): Promise<NormalizedContent>;
}
