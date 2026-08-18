import { Router } from "express";
import { loginSchema, registerSchema, loginUser, registerUser, getUserById } from "./auth.service.js";
import { asyncHandler } from "../../middleware/error.js";
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  signUserToken,
  type AuthRequest,
} from "../../middleware/auth.js";
import { logOperation } from "../../logger.js";

export const authRouter = Router();

authRouter.post(
  "/register",
  asyncHandler(async (req, res) => {
    const input = registerSchema.parse(req.body);
    const user = await registerUser(input);
    const token = signUserToken(user);
    setSessionCookie(res, token);
    logOperation({ operation: "auth.register", status: "success", userId: user.id });
    res.status(201).json({ data: { user, token } });
  }),
);

authRouter.post(
  "/login",
  asyncHandler(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const user = await loginUser(input);
    const token = signUserToken(user);
    setSessionCookie(res, token);
    logOperation({ operation: "auth.login", status: "success", userId: user.id });
    res.json({ data: { user, token } });
  }),
);

authRouter.post("/logout", (_req, res) => {
  clearSessionCookie(res);
  res.json({ data: { ok: true } });
});

authRouter.get(
  "/me",
  requireAuth,
  asyncHandler<AuthRequest>(async (req, res) => {
    const user = await getUserById(req.user.id);
    res.json({ data: user });
  }),
);
