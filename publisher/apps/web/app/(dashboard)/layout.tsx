import { Suspense, type ReactNode } from "react";
import { AppShell } from "@/components/app-shell";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell>
      <Suspense fallback={<div className="text-slate-500">Loading…</div>}>{children}</Suspense>
    </AppShell>
  );
}
