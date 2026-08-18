import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { config } from "./config.js";

type PostedState = {
  ids: string[];
};

const statePath = path.join(config.rootDir, "data", "posted.json");

export function loadPostedIds(): Set<string> {
  if (!existsSync(statePath)) {
    return new Set();
  }

  const parsed = JSON.parse(readFileSync(statePath, "utf8")) as PostedState;
  return new Set(parsed.ids ?? []);
}

export function savePostedIds(ids: Set<string>): void {
  mkdirSync(path.dirname(statePath), { recursive: true });
  const payload: PostedState = { ids: [...ids].sort() };
  writeFileSync(statePath, `${JSON.stringify(payload, null, 2)}\n`);
}
