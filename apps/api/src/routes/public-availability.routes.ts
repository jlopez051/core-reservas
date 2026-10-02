import { Router } from "express";
import { getPublicAvailability } from "../controllers/public-availability.controller";
import { publicAvailabilityRateLimit } from "../middleware/public-availability-rate-limit";
import { resolvePublicTenant } from "../middleware/resolve-public-tenant";

/**
 * `GET /api/public/tenants/:slug/availability` (Hito 22a; gate 4.4 approved
 * by the founder on 2026-10-02). Public by design, read-only. Order: rate
 * limit (no DB), then `resolvePublicTenant` (uniform 404), then the controller.
 */
export const publicAvailabilityRouter = Router();

publicAvailabilityRouter.get(
  "/api/public/tenants/:slug/availability",
  publicAvailabilityRateLimit,
  resolvePublicTenant,
  getPublicAvailability,
);
