"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";

export default function NewChannelPage() {
  const router = useRouter();
  const [bot, setBot] = useState<{ mention: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api
      .get<{ mention: string }>("/api/telegram/bot")
      .then(setBot)
      .catch(() => setBot({ mention: "your bot" }));
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const channel = await api.post<{ id: string }>("/api/channels", {
        title: form.get("title"),
        telegramChatId: form.get("telegramChatId"),
        description: form.get("description") || undefined,
      });
      router.replace(`/channels/${channel.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create channel");
    }
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-semibold">Connect a Telegram channel</h1>
      <ol className="mt-6 space-y-3 text-sm text-slate-300">
        <li>1. Create the channel record below.</li>
        <li>
          2. Open Telegram, go to your channel → Administrators → Add {bot?.mention ?? "the bot"} as an admin with
          permission to post messages.
        </li>
        <li>3. On the next screen, click Verify connection.</li>
        <li>4. Add sources. Each channel has its own sources and rules.</li>
      </ol>
      <Card className="mt-8 p-6">
        <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
          <div>
            <Label htmlFor="title">Dashboard name</Label>
            <Input id="title" name="title" placeholder="Tech News" required />
          </div>
          <div>
            <Label htmlFor="telegramChatId">Telegram username or chat ID</Label>
            <Input id="telegramChatId" name="telegramChatId" placeholder="@mychannel" required />
          </div>
          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" name="description" rows={3} />
          </div>
          {error ? <p className="text-sm text-rose-300">{error}</p> : null}
          <Button>Create channel</Button>
        </form>
      </Card>
    </div>
  );
}
