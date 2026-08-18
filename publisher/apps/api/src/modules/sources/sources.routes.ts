import { Router } from "express";
import { requireAuth, type AuthRequest } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { logOperation } from "../../logger.js";
import {
  createSource,
  createSourceSchema,
  deleteSource,
  fetchSourceNow,
  listSources,
  testSource,
  updateSource,
  updateSourceSchema,
  validateSourceInput,
} from "./sources.service.js";

export const sourcesRouter = Router();
sourcesRouter.use(requireAuth);

sourcesRouter.get(
  "/",
  asyncHandler<AuthRequest>(async (req, res) => {
    const channelId = typeof req.query.channelId === "string" ? req.query.channelId : undefined;
    const items = await listSources(req.user.id, channelId);
    res.json({ data: items });
  }),
);

sourcesRouter.post(
  "/validate",
  asyncHandler<AuthRequest>(async (req, res) => {
    const input = createSourceSchema.parse(req.body);
    const result = await validateSourceInput(input);
    res.json({ data: result });
  }),
);

sourcesRouter.patch(
  "/:id",
  asyncHandler<AuthRequest>(async (req, res) => {
    const input = updateSourceSchema.parse(req.body);
    const source = await updateSource(req.user.id, req.params.id, input);
    res.json({ data: source });
  }),
);

sourcesRouter.delete(
  "/:id",
  asyncHandler<AuthRequest>(async (req, res) => {
    await deleteSource(req.user.id, req.params.id);
    logOperation({ operation: "source.delete", status: "success", userId: req.user.id, sourceId: req.params.id });
    res.json({ data: { ok: true } });
  }),
);

sourcesRouter.post(
  "/:id/test",
  asyncHandler<AuthRequest>(async (req, res) => {
    const result = await testSource(req.user.id, req.params.id);
    logOperation({
      operation: "source.test",
      status: result.ok ? "success" : "failed",
      userId: req.user.id,
      sourceId: req.params.id,
      error: result.message,
    });
    res.json({ data: result });
  }),
);

sourcesRouter.post(
  "/:id/fetch",
  asyncHandler<AuthRequest>(async (req, res) => {
    const result = await fetchSourceNow(req.user.id, req.params.id);
    res.json({ data: result });
  }),
);

export const channelSourcesRouter = Router({ mergeParams: true });
channelSourcesRouter.use(requireAuth);

channelSourcesRouter.get(
  "/",
  asyncHandler<AuthRequest>(async (req, res) => {
    const items = await listSources(req.user.id, req.params.id);
    res.json({ data: items });
  }),
);

channelSourcesRouter.post(
  "/",
  asyncHandler<AuthRequest>(async (req, res) => {
    const input = createSourceSchema.parse(req.body);
    const source = await createSource(req.user.id, req.params.id, input);
    logOperation({
      operation: "source.create",
      status: "success",
      userId: req.user.id,
      channelId: req.params.id,
      sourceId: source.id,
    });
    res.status(201).json({ data: source });
  }),
);
