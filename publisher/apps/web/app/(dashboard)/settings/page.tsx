"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";

type User = { email: string; name: string };
type Bot = { mention: string; username?: string; id: number };

export default function SettingsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [bot, setBot] = useState<Bot | null>(null);
  const [botError, setBotError] = useState<string | null>(null);

  useEffect(() => {
    void api.get<User>("/api/auth/me").then(setUser);
    void api
      .get<Bot>("/api/telegram/bot")
      .then(setBot)
      .catch((error: unknown) => setBotError(error instanceof Error ? error.message : "Bot not configured"));
  }, []);

  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-semibold">Settings</h1>
      <Card className="mt-8 space-y-4 p-6 text-sm">
        <h2 className="text-lg font-medium">Account</h2>
        <p>Name: {user?.name}</p>
        <p>Email: {user?.email}</p>
        <p className="text-slate-500">OAuth/social login can be added later without changing channel ownership.</p>
      </Card>
      <Card className="mt-6 space-y-3 p-6 text-sm">
        <h2 className="text-lg font-medium">Telegram bot</h2>
        {bot ? (
          <>
            <p>Bot: {bot.mention}</p>
            <p>ID: {bot.id}</p>
            <p className="text-slate-400">
              The same bot publishes to every connected channel. Add it as an administrator on each channel, then verify
              from the channel page.
            </p>
          </>
        ) : (
          <p className="text-rose-300">{botError ?? "Loading…"}</p>
        )}
      </Card>
    </div>
  );
}
