import { Badge } from "./ui/card";

const tones: Record<string, "good" | "warn" | "bad" | "info" | "neutral"> = {
  PUBLISHED: "good",
  QUEUED: "info",
  PROCESSED: "info",
  DISCOVERED: "neutral",
  FAILED: "bad",
  SKIPPED: "warn",
  connected: "good",
  paused: "warn",
};

export function StatusBadge({ value }: { value: string }) {
  return <Badge tone={tones[value] ?? "neutral"}>{value.replaceAll("_", " ")}</Badge>;
}
