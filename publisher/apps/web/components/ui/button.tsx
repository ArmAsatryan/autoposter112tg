import { cn } from "@/lib/utils";
import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
};

export function Button({ className, variant = "primary", size = "md", ...props }: Props) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "px-3 py-1.5 text-sm" : "px-4 py-2 text-sm",
        variant === "primary" && "bg-accent text-ink-950 hover:bg-emerald-300",
        variant === "secondary" && "border border-white/10 bg-white/5 hover:bg-white/10",
        variant === "ghost" && "hover:bg-white/5 text-slate-300",
        variant === "danger" && "bg-rose-500/90 text-white hover:bg-rose-400",
        className,
      )}
      {...props}
    />
  );
}
