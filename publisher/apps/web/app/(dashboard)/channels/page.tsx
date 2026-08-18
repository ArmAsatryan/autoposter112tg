"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/status-badge";
import { formatDate } from "@/lib/utils";

type Channel = {
  id: string;
  title: string;
  username: string | null;
  isConnected: boolean;
  sourceCount: number;
  postsToday: number;
  lastPublishedAt: string | null;
  autoPublish: boolean;
  postingEnabled: boolean;
};

export default function ChannelsPage() {
  const [channels, setChannels] = useState<Channel[]>([]);

  async function load() {
    setChannels(await api.get<Channel[]>("/api/channels"));
  }

  useEffect(() => {
    void load();
  }, []);

  async function pause(id: string, enabled: boolean) {
    await api.post(`/api/channels/${id}/${enabled ? "pause" : "resume"}`);
    await load();
  }

  async function remove(id: string) {
    if (!confirm("Delete this channel and all of its sources/posts?")) return;
    await api.delete(`/api/channels/${id}`);
    await load();
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold">Channels</h1>
          <p className="mt-1 text-slate-400">Each channel has its own sources, schedule and publishing rules.</p>
        </div>
        <Link href="/channels/new">
          <Button>New channel</Button>
        </Link>
      </div>
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        {channels.map((channel) => (
          <Card key={channel.id} className="p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-medium">{channel.title}</h2>
                <p className="text-sm text-slate-400">{channel.username ? `@${channel.username}` : "No username"}</p>
              </div>
              <StatusBadge value={channel.isConnected ? "connected" : "pending"} />
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
              <div>
                <div className="text-slate-500">Sources</div>
                <div>{channel.sourceCount}</div>
              </div>
              <div>
                <div className="text-slate-500">Posts today</div>
                <div>{channel.postsToday}</div>
              </div>
              <div>
                <div className="text-slate-500">Last published</div>
                <div>{formatDate(channel.lastPublishedAt)}</div>
              </div>
            </div>
            <div className="mt-3 text-sm text-slate-400">
              Auto publish: {channel.autoPublish ? "ON" : "OFF"} · Posting: {channel.postingEnabled ? "ON" : "paused"}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href={`/channels/${channel.id}`}>
                <Button size="sm">Open</Button>
              </Link>
              <Link href={`/channels/${channel.id}?tab=settings`}>
                <Button size="sm" variant="secondary">
                  Settings
                </Button>
              </Link>
              <Link href={`/channels/${channel.id}?tab=sources`}>
                <Button size="sm" variant="secondary">
                  Sources
                </Button>
              </Link>
              <Button size="sm" variant="secondary" onClick={() => void pause(channel.id, channel.postingEnabled)}>
                {channel.postingEnabled ? "Pause" : "Resume"}
              </Button>
              <Button size="sm" variant="danger" onClick={() => void remove(channel.id)}>
                Delete
              </Button>
            </div>
          </Card>
        ))}
        {channels.length === 0 ? (
          <Card className="p-8 text-slate-400">No channels yet. Create one to connect the bot.</Card>
        ) : null}
      </div>
    </div>
  );
}
