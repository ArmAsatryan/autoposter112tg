import { Router } from "express";
import { requireAuth, type AuthRequest } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { logOperation } from "../../logger.js";
import {
  connectChannel,
  createChannel,
  createChannelSchema,
  deleteChannel,
  getChannelDetail,
  listChannels,
  updateChannel,
  updateChannelSchema,
  updateSettings,
  updateSettingsSchema,
} from "./channels.service.js";

export const channelsRouter = Router();
channelsRouter.use(requireAuth);

channelsRouter.get(
  "/",
  asyncHandler<AuthRequest>(async (req, res) => {
    const items = await listChannels(req.user.id);
    res.json({ data: items });
  }),
);

channelsRouter.post(
  "/",
  asyncHandler<AuthRequest>(async (req, res) => {
    const input = createChannelSchema.parse(req.body);
    const channel = await createChannel(req.user.id, input);
    logOperation({ operation: "channel.create", status: "success", userId: req.user.id, channelId: channel.id });
    res.status(201).json({ data: channel });
  }),
);

channelsRouter.get(
  "/:id",
  asyncHandler<AuthRequest>(async (req, res) => {
    const channel = await getChannelDetail(req.user.id, req.params.id);
    res.json({ data: channel });
  }),
);

channelsRouter.patch(
  "/:id",
  asyncHandler<AuthRequest>(async (req, res) => {
    const input = updateChannelSchema.parse(req.body);
    const channel = await updateChannel(req.user.id, req.params.id, input);
    res.json({ data: channel });
  }),
);

channelsRouter.delete(
  "/:id",
  asyncHandler<AuthRequest>(async (req, res) => {
    await deleteChannel(req.user.id, req.params.id);
    logOperation({ operation: "channel.delete", status: "success", userId: req.user.id, channelId: req.params.id });
    res.json({ data: { ok: true } });
  }),
);

channelsRouter.post(
  "/:id/connect",
  asyncHandler<AuthRequest>(async (req, res) => {
    const channel = await connectChannel(req.user.id, req.params.id);
    logOperation({
      operation: "channel.connect",
      status: "success",
      userId: req.user.id,
      channelId: channel.id,
    });
    res.json({ data: channel });
  }),
);

channelsRouter.patch(
  "/:id/settings",
  asyncHandler<AuthRequest>(async (req, res) => {
    const input = updateSettingsSchema.parse(req.body);
    const settings = await updateSettings(req.user.id, req.params.id, input);
    logOperation({
      operation: "channel.settings.update",
      status: "success",
      userId: req.user.id,
      channelId: req.params.id,
    });
    res.json({ data: settings });
  }),
);

channelsRouter.post(
  "/:id/pause",
  asyncHandler<AuthRequest>(async (req, res) => {
    const settings = await updateSettings(req.user.id, req.params.id, { postingEnabled: false });
    res.json({ data: settings });
  }),
);

channelsRouter.post(
  "/:id/resume",
  asyncHandler<AuthRequest>(async (req, res) => {
    const settings = await updateSettings(req.user.id, req.params.id, { postingEnabled: true });
    res.json({ data: settings });
  }),
);
