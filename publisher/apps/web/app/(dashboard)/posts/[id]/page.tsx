"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { TelegramPreview } from "@/components/telegram-preview";
import { formatDate } from "@/lib/utils";

type Preview = {
  post: {
    id: string;
    title: string | null;
    content: string;
    originalUrl: string;
    imageUrl: string | null;
    status: string;
    channelTitle: string;
    sourceName: string;
    telegramMessageId: string | null;
    errorMessage: string | null;
    publishedAt: string | null;
  };
  formatted: { text: string; caption: string; imageUrls: string[]; mediaItems?: Array<{ kind: "photo" | "video"; url: string }> };
};

const SETTLE_MS = 12_000;
const POLL_MS = 600;

export default function PostDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function load(): Promise<Preview> {
    const preview = await api.get<Preview>(`/api/posts/${params.id}/preview?t=${Date.now()}`);
    setData(preview);
    return preview;
  }

  useEffect(() => {
    void load().catch((error: unknown) => {
      setActionError(error instanceof Error ? error.message : "Failed to load post");
    });
  }, [params.id]);

  async function pollUntilSettled(): Promise<void> {
    const started = Date.now();
    while (Date.now() - started < SETTLE_MS) {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      const preview = await load();
      if (preview.post.status !== "QUEUED") {
        return;
      }
    }
  }

  async function run(action: "publish" | "retry" | "skip"): Promise<void> {
    setBusy(action);
    setActionError(null);
    try {
      await api.post(`/api/posts/${params.id}/${action}`);
      if (action === "skip") {
        await load();
      } else {
        await pollUntilSettled();
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Action failed");
      await load().catch(() => undefined);
    } finally {
      setBusy(null);
    }
  }

  if (!data) {
    return <div className="text-slate-500">{actionError ?? "Loading post…"}</div>;
  }
  const { post, formatted } = data;
  const disabled = Boolean(busy);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <div>
        <button onClick={() => router.back()} className="text-sm text-slate-500">
          ← Posts
        </button>
        <h1 className="mt-2 text-3xl font-semibold">{post.title ?? "Untitled"}</h1>
        <div className="mt-2 flex gap-2 text-sm text-slate-400">
          <StatusBadge value={post.status} />
          <span>{post.channelTitle}</span>
          <span>{post.sourceName}</span>
        </div>
        <Card className="mt-6 space-y-3 p-6 text-sm">
          <p>
            <span className="text-slate-500">URL:</span>{" "}
            <a className="text-accent" href={post.originalUrl} target="_blank" rel="noreferrer">
              {post.originalUrl}
            </a>
          </p>
          <p>
            <span className="text-slate-500">Published:</span> {formatDate(post.publishedAt)}
          </p>
          <p>
            <span className="text-slate-500">Telegram message:</span> {post.telegramMessageId ?? "—"}
          </p>
          {post.errorMessage ? (
            <p className={post.status === "FAILED" ? "text-rose-300" : "text-amber-300"}>{post.errorMessage}</p>
          ) : null}
          {actionError ? <p className="text-rose-300">{actionError}</p> : null}
          {busy && post.status === "QUEUED" && !post.errorMessage ? (
            <p className="text-slate-400">Publishing to Telegram…</p>
          ) : null}
          <p className="whitespace-pre-wrap text-slate-300">{post.content}</p>
        </Card>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button disabled={disabled} onClick={() => void run("publish")}>
            {busy === "publish" ? "Publishing…" : "Publish"}
          </Button>
          <Button variant="secondary" disabled={disabled} onClick={() => void run("retry")}>
            {busy === "retry" ? "Retrying…" : "Retry"}
          </Button>
          <Button variant="secondary" disabled={disabled} onClick={() => void run("skip")}>
            Skip
          </Button>
          <Button
            variant="danger"
            disabled={disabled}
            onClick={() => {
              if (confirm("Delete this post?")) void api.delete(`/api/posts/${post.id}`).then(() => router.push("/posts"));
            }}
          >
            Delete
          </Button>
        </div>
      </div>
      <div>
        <h2 className="mb-3 text-sm uppercase tracking-wide text-slate-500">Telegram preview</h2>
        <TelegramPreview
          title={post.title}
          text={formatted.text}
          imageUrl={formatted.imageUrls[0] ?? post.imageUrl}
          mediaItems={formatted.mediaItems}
        />
      </div>
    </div>
  );
}
