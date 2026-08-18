import { Router } from "express";
import { requireAuth, type AuthRequest } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { getDashboard } from "./dashboard.service.js";

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

dashboardRouter.get(
  "/",
  asyncHandler<AuthRequest>(async (req, res) => {
    const stats = await getDashboard(req.user.id);
    res.json({ data: stats });
  }),
);
