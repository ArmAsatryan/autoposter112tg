"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { formatDate } from "@/lib/utils";
import { SourceWizard } from "@/components/source-wizard";
import { Button } from "@/components/ui/button";

type Source = {
  id: string;
  channelId: string;
  channelTitle: string;
  type: string;
  name: string;
  url: string;
  isActive: boolean;
  lastSuccessfulFetchAt: string | null;
  lastError: string | null;
  discoveredCount: number;
  publishedCount: number;
};

export default function SourcesPage() {
  const [sources, setSources] = useState<Source[]>([]);
  const [channels, setChannels] = useState<Array<{ id: string; title: string }>>([]);
  const [wizardFor, setWizardFor] = useState<string | null>(null);

  async function load() {
    const [sourceRows, channelRows] = await Promise.all([
      api.get<Source[]>("/api/sources"),
      api.get<Array<{ id: string; title: string }>>("/api/channels"),
    ]);
    setSources(sourceRows);
    setChannels(channelRows);
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold">Sources</h1>
          <p className="mt-1 text-slate-400">Every source belongs to exactly one channel.</p>
        </div>
        {channels[0] ? (
          <Button onClick={() => setWizardFor(channels[0].id)}>Add source</Button>
        ) : null}
      </div>
      <Card className="mt-8 overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Channel</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Discovered</th>
              <th className="px-4 py-3">Published</th>
              <th className="px-4 py-3">Last success</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {sources.map((source) => (
              <tr key={source.id} className="border-t border-white/5">
                <td className="px-4 py-3">
                  <div className="font-medium">{source.name}</div>
                  <div className="text-xs text-slate-500">{source.url}</div>
                  {source.lastError ? <div className="text-xs text-rose-300">{source.lastError}</div> : null}
                </td>
                <td className="px-4 py-3">
                  <Link className="text-accent" href={`/channels/${source.channelId}`}>
                    {source.channelTitle}
                  </Link>
                </td>
                <td className="px-4 py-3">{source.type}</td>
                <td className="px-4 py-3">{source.discoveredCount}</td>
                <td className="px-4 py-3">{source.publishedCount}</td>
                <td className="px-4 py-3">{formatDate(source.lastSuccessfulFetchAt)}</td>
                <td className="px-4 py-3">
                  <StatusBadge value={source.isActive ? "ON" : "OFF"} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {wizardFor ? (
        <SourceWizard
          channelId={wizardFor}
          onClose={() => setWizardFor(null)}
          onCreated={() => {
            setWizardFor(null);
            void load();
          }}
        />
      ) : null}
    </div>
  );
}
