import { Router } from "express";
import { createPublicBooking } from "../controllers/public-booking.controller";
import { resolvePublicTenant } from "../middleware/resolve-public-tenant";
import { publicBookingRateLimit } from "../middleware/public-booking-rate-limit";
import { validateBody } from "../middleware/validate";
import { createPublicBookingSchema } from "../schemas/public-booking.schema";

/**
 * `POST /api/public/tenants/:slug/bookings` — Hito 8, Fase 2: the system's
 * first public, unauthenticated WRITE endpoint. No
 * `authenticate`/`authorize`/`platformAuth` (public by design, same as the
 * Fase 1 read routes) — see the mandatory pre-implementation reviews:
 * `docs/hitos/cto-memo-hito8-fase2-public-booking-write.md` and
 * `docs/hitos/appsec-review-hito8-fase2-public-booking-write.md`.
 *
 * Middleware order is NOT incidental — appsec finding F7 requires exactly
 * this sequence, cheapest / no-DB-write checks first:
 * 1. `publicBookingRateLimit` — in-memory per-IP rate limit, zero DB access.
 * 2. `resolvePublicTenant` — reused unchanged from Fase 1; one read,
 *    uniform 404 for an unknown or deactivated `:slug`.
 * 3. `validateBody(createPublicBookingSchema)` — Zod `.strict()` shape
 *    validation, zero DB access. Note the honeypot (`website`) and the
 *    `startTime` clock-tolerance rule are intentionally NOT enforced here
 *    (see `schemas/public-booking.schema.ts` and
 *    `services/public-booking.service.ts` for why both live in the
 *    service layer instead).
 * 4. `createPublicBooking` (controller) -> `publicBookingService` ->
 *    honeypot check (zero DB access; short-circuits with a fake success,
 *    touching neither `User` nor `Booking`) -> per-phone abuse caps ->
 *    `bookingService.createBooking` (Fase 1-era file, UNCHANGED).
 */
export const publicBookingRouter = Router();

publicBookingRouter.post(
  "/api/public/tenants/:slug/bookings",
  publicBookingRateLimit,
  resolvePublicTenant,
  validateBody(createPublicBookingSchema),
  createPublicBooking,
);
