"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { StatusBadge } from "@/components/status-badge";
import { SourceWizard } from "@/components/source-wizard";
import { formatDate } from "@/lib/utils";
import { cn } from "@/lib/utils";

type ChannelDetail = {
  id: string;
  title: string;
  username: string | null;
  telegramChatId: string;
  isConnected: boolean;
  isActive: boolean;
  description: string | null;
  settings: {
    postingEnabled: boolean;
    autoPublish: boolean;
    postingFrequencyMinutes: number;
    maxPostsPerDay: number;
    includeImages: boolean;
    includeSourceLink: boolean;
    includeTitle: boolean;
    includeSummary: boolean;
    imageStrategy: string;
    customFooter: string | null;
    hashtags: string[];
    timezone: string;
    maxPostLength: number;
  } | null;
  sources: Array<{
    id: string;
    name: string;
    type: string;
    url: string;
    isActive: boolean;
    lastSuccessfulFetchAt: string | null;
    lastError: string | null;
  }>;
  posts: Array<{
    id: string;
    title: string | null;
    status: string;
    createdAt: string;
  }>;
};

const tabs = ["overview", "sources", "posts", "queue", "settings"] as const;

export default function ChannelDetailPage() {
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const tab = (search.get("tab") as (typeof tabs)[number] | null) ?? "overview";
  const [channel, setChannel] = useState<ChannelDetail | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);

  async function load() {
    setChannel(await api.get<ChannelDetail>(`/api/channels/${params.id}`));
  }

  useEffect(() => {
    void load();
  }, [params.id]);

  async function connect() {
    setMessage(null);
    try {
      await api.post(`/api/channels/${params.id}/connect`);
      setMessage("Bot can post to this channel.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Verification failed");
    }
  }

  if (!channel) return <div className="text-slate-500">Loading channel…</div>;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/channels" className="text-sm text-slate-500">
            ← Channels
          </Link>
          <h1 className="mt-2 text-3xl font-semibold">{channel.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-400">
            <StatusBadge value={channel.isConnected ? "connected" : "pending"} />
            <span>Auto publishing: {channel.settings?.autoPublish ? "ON" : "OFF"}</span>
            <span>{channel.username ? `@${channel.username}` : channel.telegramChatId}</span>
          </div>
        </div>
        {!channel.isConnected ? (
          <Button onClick={() => void connect()}>Verify connection</Button>
        ) : null}
      </div>
      {message ? <p className="mt-4 text-sm text-accent">{message}</p> : null}

      <div className="mt-6 flex gap-2 border-b border-white/10 pb-2">
        {tabs.map((item) => (
          <Link
            key={item}
            href={`/channels/${channel.id}?tab=${item}`}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm capitalize",
              tab === item ? "bg-white/10 text-white" : "text-slate-400 hover:text-white",
            )}
          >
            {item}
          </Link>
        ))}
      </div>

      {tab === "overview" ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Card className="p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-medium">Sources</h2>
              <Button size="sm" onClick={() => setWizardOpen(true)}>
                Add source
              </Button>
            </div>
            <div className="mt-4 space-y-3">
              {channel.sources.map((source) => (
                <div key={source.id} className="flex items-center justify-between text-sm">
                  <div>
                    <div className="font-medium">{source.name}</div>
                    <div className="text-slate-500">
                      {source.type} · {source.url}
                    </div>
                  </div>
                  <StatusBadge value={source.isActive ? "ON" : "OFF"} />
                </div>
              ))}
              {channel.sources.length === 0 ? <p className="text-sm text-slate-500">No sources yet.</p> : null}
            </div>
          </Card>
          <Card className="p-6">
            <h2 className="text-lg font-medium">Recent posts</h2>
            <div className="mt-4 space-y-3">
              {channel.posts.map((post) => (
                <Link key={post.id} href={`/posts/${post.id}`} className="flex items-center justify-between text-sm">
                  <span>{post.title ?? "Untitled"}</span>
                  <StatusBadge value={post.status} />
                </Link>
              ))}
              {channel.posts.length === 0 ? <p className="text-sm text-slate-500">Nothing discovered yet.</p> : null}
            </div>
          </Card>
        </div>
      ) : null}

      {tab === "sources" ? (
        <SourcesTab channelId={channel.id} sources={channel.sources} onChange={() => void load()} onAdd={() => setWizardOpen(true)} />
      ) : null}

      {tab === "posts" ? <ChannelPosts channelId={channel.id} /> : null}
      {tab === "queue" ? <ChannelQueue channelId={channel.id} /> : null}
      {tab === "settings" && channel.settings ? (
        <ChannelSettingsForm channelId={channel.id} settings={channel.settings} onSaved={() => void load()} />
      ) : null}

      {wizardOpen ? (
        <SourceWizard
          channelId={channel.id}
          onClose={() => setWizardOpen(false)}
          onCreated={() => {
            setWizardOpen(false);
            void load();
          }}
        />
      ) : null}
    </div>
  );
}

function SourcesTab({
  channelId,
  sources,
  onChange,
  onAdd,
}: {
  channelId: string;
  sources: ChannelDetail["sources"];
  onChange: () => void;
  onAdd: () => void;
}) {
  return (
    <Card className="mt-6 p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">Sources</h2>
        <Button size="sm" onClick={onAdd}>
          Add source
        </Button>
      </div>
      <div className="mt-4 divide-y divide-white/5">
        {sources.map((source) => (
          <div key={source.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div>
              <div className="font-medium">{source.name}</div>
              <div className="text-sm text-slate-500">
                {source.type} · {source.url}
              </div>
              <div className="text-xs text-slate-500">
                Last success: {formatDate(source.lastSuccessfulFetchAt)}
                {source.lastError ? ` · Error: ${source.lastError}` : ""}
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void api.patch(`/api/sources/${source.id}`, { isActive: !source.isActive }).then(onChange)}
              >
                {source.isActive ? "Disable" : "Enable"}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void api.post(`/api/sources/${source.id}/test`)}>
                Test
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void api.post(`/api/sources/${source.id}/fetch`).then(onChange)}>
                Fetch now
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => {
                  if (confirm("Delete this source?")) void api.delete(`/api/sources/${source.id}`).then(onChange);
                }}
              >
                Delete
              </Button>
            </div>
          </div>
        ))}
      </div>
      <p className="hidden">{channelId}</p>
    </Card>
  );
}

function ChannelPosts({ channelId }: { channelId: string }) {
  const [items, setItems] = useState<Array<{ id: string; title: string | null; status: string; createdAt: string }>>([]);
  useEffect(() => {
    void api
      .get<{ items: typeof items }>(`/api/posts?channelId=${channelId}&pageSize=50`)
      .then((result) => setItems(result.items));
  }, [channelId]);
  return (
    <Card className="mt-6 p-6">
      {items.map((post) => (
        <Link key={post.id} href={`/posts/${post.id}`} className="flex items-center justify-between border-b border-white/5 py-3 text-sm">
          <span>{post.title ?? "Untitled"}</span>
          <StatusBadge value={post.status} />
        </Link>
      ))}
      {items.length === 0 ? <p className="text-sm text-slate-500">No posts for this channel.</p> : null}
    </Card>
  );
}

function ChannelQueue({ channelId }: { channelId: string }) {
  const [items, setItems] = useState<Array<{ id: string; title: string | null; status: string }>>([]);
  useEffect(() => {
    void api
      .get<{ items: typeof items }>(`/api/posts?channelId=${channelId}&status=QUEUED`)
      .then((result) => setItems(result.items));
  }, [channelId]);
  return (
    <Card className="mt-6 p-6">
      {items.map((post) => (
        <div key={post.id} className="flex items-center justify-between py-3 text-sm">
          <span>{post.title ?? "Untitled"}</span>
          <StatusBadge value={post.status} />
        </div>
      ))}
      {items.length === 0 ? <p className="text-sm text-slate-500">Queue is empty for this channel.</p> : null}
    </Card>
  );
}

function ChannelSettingsForm({
  channelId,
  settings,
  onSaved,
}: {
  channelId: string;
  settings: NonNullable<ChannelDetail["settings"]>;
  onSaved: () => void;
}) {
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api.patch(`/api/channels/${channelId}/settings`, {
        postingEnabled: form.get("postingEnabled") === "on",
        autoPublish: form.get("autoPublish") === "on",
        includeImages: form.get("includeImages") === "on",
        includeSourceLink: form.get("includeSourceLink") === "on",
        includeTitle: form.get("includeTitle") === "on",
        includeSummary: form.get("includeSummary") === "on",
        postingFrequencyMinutes: Number(form.get("postingFrequencyMinutes")),
        maxPostsPerDay: Number(form.get("maxPostsPerDay")),
        maxPostLength: Number(form.get("maxPostLength")),
        timezone: form.get("timezone"),
        imageStrategy: form.get("imageStrategy"),
        customFooter: form.get("customFooter") || null,
        hashtags: String(form.get("hashtags") ?? "")
          .split(/[\s,]+/)
          .map((tag) => tag.replace(/^#/, ""))
          .filter(Boolean),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    }
  }

  const defaults = useMemo(() => settings, [settings]);

  return (
    <Card className="mt-6 p-6">
      <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => void onSubmit(event)}>
        <label className="flex items-center gap-2 text-sm">
          <input name="postingEnabled" type="checkbox" defaultChecked={defaults.postingEnabled} /> Posting enabled
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input name="autoPublish" type="checkbox" defaultChecked={defaults.autoPublish} /> Auto publish
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input name="includeImages" type="checkbox" defaultChecked={defaults.includeImages} /> Include images
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input name="includeSourceLink" type="checkbox" defaultChecked={defaults.includeSourceLink} /> Include source link
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input name="includeTitle" type="checkbox" defaultChecked={defaults.includeTitle} /> Include title
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input name="includeSummary" type="checkbox" defaultChecked={defaults.includeSummary} /> Include summary
        </label>
        <div>
          <Label>Frequency (minutes)</Label>
          <Input name="postingFrequencyMinutes" type="number" defaultValue={defaults.postingFrequencyMinutes} />
        </div>
        <div>
          <Label>Max posts / day</Label>
          <Input name="maxPostsPerDay" type="number" defaultValue={defaults.maxPostsPerDay} />
        </div>
        <div>
          <Label>Max post length</Label>
          <Input name="maxPostLength" type="number" defaultValue={defaults.maxPostLength} />
        </div>
        <div>
          <Label>Timezone</Label>
          <Input name="timezone" defaultValue={defaults.timezone} />
        </div>
        <div>
          <Label>Image strategy</Label>
          <select
            name="imageStrategy"
            defaultValue={defaults.imageStrategy}
            className="w-full rounded-lg border border-white/10 bg-ink-900 px-3 py-2 text-sm"
          >
            <option>FIRST_IMAGE</option>
            <option>BEST_IMAGE</option>
            <option>ALL_IMAGES</option>
            <option>NO_IMAGE</option>
          </select>
        </div>
        <div>
          <Label>Hashtags</Label>
          <Input name="hashtags" defaultValue={defaults.hashtags.join(" ")} />
        </div>
        <div className="md:col-span-2">
          <Label>Custom footer</Label>
          <Textarea name="customFooter" rows={3} defaultValue={defaults.customFooter ?? ""} />
        </div>
        {error ? <p className="text-sm text-rose-300 md:col-span-2">{error}</p> : null}
        <Button className="md:col-span-2 w-fit">Save settings</Button>
      </form>
    </Card>
  );
}
