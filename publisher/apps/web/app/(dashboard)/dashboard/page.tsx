"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/utils";

type Stats = {
  totalChannels: number;
  activeSources: number;
  postsPublishedToday: number;
  postsQueued: number;
  failedPosts: number;
  recentActivity: Array<{
    id: string;
    operation: string;
    status: string;
    error: string | null;
    createdAt: string;
  }>;
};

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    void api.get<Stats>("/api/dashboard").then(setStats);
  }, []);

  const cards = [
    { label: "Channels", value: stats?.totalChannels ?? "—" },
    { label: "Active sources", value: stats?.activeSources ?? "—" },
    { label: "Published today", value: stats?.postsPublishedToday ?? "—" },
    { label: "Queued", value: stats?.postsQueued ?? "—" },
    { label: "Failed", value: stats?.failedPosts ?? "—" },
  ];

  return (
    <div>
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-semibold">Dashboard</h1>
          <p className="mt-1 text-slate-400">One bot, independent rules per channel.</p>
        </div>
        <Link href="/channels/new" className="text-sm text-accent">
          + New channel
        </Link>
      </div>
      <div className="mt-8 grid gap-4 md:grid-cols-5">
        {cards.map((card) => (
          <Card key={card.label} className="p-5">
            <div className="text-xs uppercase tracking-wide text-slate-500">{card.label}</div>
            <div className="mt-2 text-3xl font-semibold">{card.value}</div>
          </Card>
        ))}
      </div>
      <Card className="mt-8 p-6">
        <h2 className="text-lg font-medium">Recent activity</h2>
        <div className="mt-4 divide-y divide-white/5">
          {(stats?.recentActivity ?? []).length === 0 ? (
            <p className="text-sm text-slate-500">No jobs yet. Connect a channel and add a source.</p>
          ) : (
            stats?.recentActivity.map((item) => (
              <div key={item.id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <div className="font-medium">{item.operation}</div>
                  <div className="text-slate-500">{item.error ?? item.status}</div>
                </div>
                <div className="text-slate-500">{formatDate(item.createdAt)}</div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
