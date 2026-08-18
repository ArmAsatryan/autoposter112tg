"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { formatDate } from "@/lib/utils";

type QueueResponse = {
  jobs: Array<{
    id?: string;
    name: string;
    state: string;
    attemptsMade: number;
    timestamp: number;
    failedReason?: string;
  }>;
  logs: Array<{
    id: string;
    operation: string;
    status: string;
    error: string | null;
    createdAt: string;
  }>;
};

export default function QueuePage() {
  const [data, setData] = useState<QueueResponse | null>(null);

  useEffect(() => {
    void api.get<QueueResponse>("/api/queue").then(setData);
  }, []);

  return (
    <div>
      <h1 className="text-3xl font-semibold">Queue</h1>
      <p className="mt-1 text-slate-400">Background fetch, process and publish jobs.</p>
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="text-lg font-medium">BullMQ jobs</h2>
          <div className="mt-4 space-y-3">
            {(data?.jobs ?? []).map((job) => (
              <div key={`${job.name}-${job.id}`} className="flex items-center justify-between text-sm">
                <div>
                  <div className="font-medium">{job.name}</div>
                  <div className="text-slate-500">{job.failedReason ?? `attempts ${job.attemptsMade}`}</div>
                </div>
                <StatusBadge value={job.state} />
              </div>
            ))}
            {(data?.jobs ?? []).length === 0 ? <p className="text-sm text-slate-500">No live jobs.</p> : null}
          </div>
        </Card>
        <Card className="p-6">
          <h2 className="text-lg font-medium">Job log</h2>
          <div className="mt-4 space-y-3">
            {(data?.logs ?? []).map((log) => (
              <div key={log.id} className="flex items-center justify-between text-sm">
                <div>
                  <div>{log.operation}</div>
                  <div className="text-slate-500">{log.error ?? log.status}</div>
                </div>
                <div className="text-slate-500">{formatDate(log.createdAt)}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
