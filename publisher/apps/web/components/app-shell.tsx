"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  Radio,
  Rss,
  FileText,
  ListTodo,
  Settings,
  LogOut,
  Send,
} from "lucide-react";
import { api, setToken } from "@/lib/api";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/channels", label: "Channels", icon: Radio },
  { href: "/sources", label: "Sources", icon: Rss },
  { href: "/posts", label: "Posts", icon: FileText },
  { href: "/queue", label: "Queue", icon: ListTodo },
  { href: "/settings", label: "Settings", icon: Settings },
];

type User = { id: string; email: string; name: string };

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    api
      .get<User>("/api/auth/me")
      .then(setUser)
      .catch(() => router.replace("/login"));
  }, [router]);

  async function logout() {
    await api.post("/api/auth/logout");
    setToken(null);
    router.replace("/login");
  }

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-64 flex-col border-r border-white/10 bg-ink-900/90 px-4 py-5">
        <div className="mb-8 flex items-center gap-3 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/15 text-accent">
            <Send size={18} />
          </div>
          <div>
            <div className="text-sm font-semibold">Auto Publisher</div>
            <div className="text-[11px] text-slate-500">Telegram · multi-channel</div>
          </div>
        </div>
        <nav className="flex flex-1 flex-col gap-1">
          {nav.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition",
                  active ? "bg-accent/15 text-accent" : "text-slate-400 hover:bg-white/5 hover:text-white",
                )}
              >
                <Icon size={16} />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 pt-4">
          <div className="px-3 text-xs text-slate-500">{user?.email ?? "…"}</div>
          <button
            onClick={() => void logout()}
            className="mt-2 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-400 hover:bg-white/5 hover:text-white"
          >
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </aside>
      <main className="flex-1 px-8 py-8">{user ? children : <div className="text-slate-500">Loading…</div>}</main>
    </div>
  );
}
