import { Router } from "express";
import { requireAuth, type AuthRequest } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { logOperation } from "../../logger.js";
import {
  deletePost,
  getOwnedPost,
  listPosts,
  listPostsQuerySchema,
  previewPost,
  publishPost,
  skipPost,
} from "./posts.service.js";

export const postsRouter = Router();
postsRouter.use(requireAuth);

postsRouter.get(
  "/",
  asyncHandler<AuthRequest>(async (req, res) => {
    const query = listPostsQuerySchema.parse(req.query);
    const result = await listPosts(req.user.id, query);
    res.json({ data: result });
  }),
);

postsRouter.get(
  "/:id",
  asyncHandler<AuthRequest>(async (req, res) => {
    const post = await getOwnedPost(req.params.id, req.user.id);
    res.json({ data: post });
  }),
);

postsRouter.get(
  "/:id/preview",
  asyncHandler<AuthRequest>(async (req, res) => {
    const preview = await previewPost(req.params.id, req.user.id);
    res.json({ data: preview });
  }),
);

postsRouter.post(
  "/:id/publish",
  asyncHandler<AuthRequest>(async (req, res) => {
    const result = await publishPost(req.params.id, req.user.id);
    logOperation({
      operation: "post.publish",
      status: "success",
      userId: req.user.id,
      postId: req.params.id,
      jobId: result.jobId,
    });
    res.json({ data: result });
  }),
);

postsRouter.post(
  "/:id/retry",
  asyncHandler<AuthRequest>(async (req, res) => {
    const result = await publishPost(req.params.id, req.user.id);
    logOperation({
      operation: "post.retry",
      status: "success",
      userId: req.user.id,
      postId: req.params.id,
      jobId: result.jobId,
    });
    res.json({ data: result });
  }),
);

postsRouter.post(
  "/:id/skip",
  asyncHandler<AuthRequest>(async (req, res) => {
    const post = await skipPost(req.params.id, req.user.id);
    res.json({ data: post });
  }),
);

postsRouter.delete(
  "/:id",
  asyncHandler<AuthRequest>(async (req, res) => {
    await deletePost(req.params.id, req.user.id);
    res.json({ data: { ok: true } });
  }),
);
