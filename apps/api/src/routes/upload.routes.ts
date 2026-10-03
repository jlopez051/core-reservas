import { Router } from "express";
import { uploadImage } from "../controllers/upload.controller";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { rawImageBody } from "../middleware/raw-image-body";
import { uploadRateLimit } from "../middleware/upload-rate-limit";

/**
 * `/api/uploads/images` (Hito 25c, F8; gate 4.3 approved by Juan on 2026-10-03). Authenticated, `TENANT_ADMIN`
 * only, not public. Order: session -> role -> per-business limit -> body (read only after all of them pass, so an
 * anonymous or over-limit caller never makes the server buffer 5 MB) -> controller.
 */
export const uploadRouter = Router();

uploadRouter.post("/api/uploads/images", authenticate, authorize("TENANT_ADMIN"), uploadRateLimit, rawImageBody, uploadImage);
