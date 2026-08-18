import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { UnauthorizedError, type PublicUser } from "@publisher/shared";
import { loadConfig } from "@publisher/config";

export type AuthRequest = Request & { user: PublicUser };

type JwtPayload = {
  sub: string;
  email: string;
  name: string;
};

export function signUserToken(user: { id: string; email: string; name: string }): string {
  const config = loadConfig();
  return jwt.sign({ sub: user.id, email: user.email, name: user.name } satisfies JwtPayload, config.JWT_SECRET, {
    expiresIn: config.JWT_EXPIRES_IN,
  });
}

export function readAccessToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) {
    return header.slice("Bearer ".length).trim();
  }
  const config = loadConfig();
  const cookie = req.cookies?.[config.COOKIE_NAME];
  return typeof cookie === "string" ? cookie : undefined;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  try {
    const token = readAccessToken(req);
    if (!token) {
      throw new UnauthorizedError();
    }
    const config = loadConfig();
    const payload = jwt.verify(token, config.JWT_SECRET) as JwtPayload;
    (req as AuthRequest).user = {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      createdAt: "",
    };
    next();
  } catch (error) {
    next(error instanceof UnauthorizedError ? error : new UnauthorizedError("Invalid or expired session"));
  }
}

export function setSessionCookie(res: Response, token: string): void {
  const config = loadConfig();
  res.cookie(config.COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

export function clearSessionCookie(res: Response): void {
  const config = loadConfig();
  res.clearCookie(config.COOKIE_NAME, { path: "/" });
}
