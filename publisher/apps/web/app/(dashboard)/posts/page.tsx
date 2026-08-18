"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { formatDate } from "@/lib/utils";

type Post = {
  id: string;
  title: string | null;
  sourceName: string;
  channelTitle: string;
  status: string;
  publishedAt: string | null;
  telegramMessageId: string | null;
};

const statuses = ["", "DISCOVERED", "PROCESSED", "QUEUED", "PUBLISHED", "FAILED", "SKIPPED"];

export default function PostsPage() {
  const [items, setItems] = useState<Post[]>([]);
  const [status, setStatus] = useState("");
  const [channels, setChannels] = useState<Array<{ id: string; title: string }>>([]);
  const [channelId, setChannelId] = useState("");

  useEffect(() => {
    void api.get<Array<{ id: string; title: string }>>("/api/channels").then(setChannels);
  }, []);

  useEffect(() => {
    const query = new URLSearchParams();
    if (status) query.set("status", status);
    if (channelId) query.set("channelId", channelId);
    query.set("pageSize", "50");
    void api.get<{ items: Post[] }>(`/api/posts?${query.toString()}`).then((result) => setItems(result.items));
  }, [status, channelId]);

  return (
    <div>
      <h1 className="text-3xl font-semibold">Posts</h1>
      <div className="mt-4 flex gap-3">
        <select
          value={channelId}
          onChange={(event) => setChannelId(event.target.value)}
          className="rounded-lg border border-white/10 bg-ink-900 px-3 py-2 text-sm"
        >
          <option value="">All channels</option>
          {channels.map((channel) => (
            <option key={channel.id} value={channel.id}>
              {channel.title}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="rounded-lg border border-white/10 bg-ink-900 px-3 py-2 text-sm"
        >
          {statuses.map((item) => (
            <option key={item} value={item}>
              {item || "All statuses"}
            </option>
          ))}
        </select>
      </div>
      <Card className="mt-6 overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Post</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Channel</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Published</th>
              <th className="px-4 py-3">Telegram ID</th>
            </tr>
          </thead>
          <tbody>
            {items.map((post) => (
              <tr key={post.id} className="border-t border-white/5">
                <td className="px-4 py-3">
                  <Link href={`/posts/${post.id}`} className="text-accent">
                    {post.title ?? "Untitled"}
                  </Link>
                </td>
                <td className="px-4 py-3">{post.sourceName}</td>
                <td className="px-4 py-3">{post.channelTitle}</td>
                <td className="px-4 py-3">
                  <StatusBadge value={post.status} />
                </td>
                <td className="px-4 py-3">{formatDate(post.publishedAt)}</td>
                <td className="px-4 py-3">{post.telegramMessageId ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
