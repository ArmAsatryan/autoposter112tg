import type { Request, Response, NextFunction } from "express";
import { loadConfig } from "@publisher/config";

export function originGuard(req: Request, res: Response, next: NextFunction): void {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    next();
    return;
  }

  const config = loadConfig();
  const origin = req.headers.origin;
  const allowed = new URL(config.APP_URL).origin;
  if (!origin || origin === allowed) {
    next();
    return;
  }

  res.status(403).json({
    error: { code: "FORBIDDEN", message: "Cross-origin request blocked" },
  });
}
