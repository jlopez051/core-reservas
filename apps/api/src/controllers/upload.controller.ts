import type { Request, Response } from "express";
import type { ApiSuccessResponse } from "@core-reservas/types";
import { imageUploadService } from "../services/image-upload.service";
import { getAuth } from "../utils/request-auth";

/**
 * POST /api/uploads/images — Hito 25c (F8). `TENANT_ADMIN` only. Body: the image bytes with `Content-Type`
 * `image/jpeg`, `image/png` or `image/webp` (max 5 MB). Answers `201 { url }`, the public URL to save in an image
 * field. The tenant folder comes from the session, never from the request.
 */
export async function uploadImage(req: Request, res: Response<ApiSuccessResponse<{ url: string }>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const result = await imageUploadService.uploadImage(tenantId, req.body);
  res.status(201).json({ success: true, data: result });
}
