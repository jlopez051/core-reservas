import type { RequestHandler } from "express";
import { createIpRateLimit } from "./ip-rate-limit";

/**
 * Per-client rate limiter for `GET /api/public/tenants/:slug/availability`
 * (Hito 22a). The portal asks once per day/resource the customer looks at,
 * so the numbers are generous for a person and low for a scraper:
 * - Burst: 120 requests / 10 minutes.
 * - Sustained: 1000 requests / 24 hours.
 */
export const AVAILABILITY_BURST_WINDOW_MS = 10 * 60 * 1000;
export const AVAILABILITY_BURST_LIMIT = 120;
export const AVAILABILITY_SUSTAINED_WINDOW_MS = 24 * 60 * 60 * 1000;
export const AVAILABILITY_SUSTAINED_LIMIT = 1000;

/** The production instance, mounted in `routes/public-availability.routes.ts`. */
export const publicAvailabilityRateLimit: RequestHandler = createIpRateLimit([
  { windowMs: AVAILABILITY_BURST_WINDOW_MS, max: AVAILABILITY_BURST_LIMIT },
  { windowMs: AVAILABILITY_SUSTAINED_WINDOW_MS, max: AVAILABILITY_SUSTAINED_LIMIT },
]);
