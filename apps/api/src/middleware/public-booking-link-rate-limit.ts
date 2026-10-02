import type { RequestHandler } from "express";
import { createIpRateLimit } from "./ip-rate-limit";

/**
 * Per-client rate limiter for the customer's booking link (Hito 22a):
 * `GET /api/public/bookings/:token` and `POST /api/public/bookings/:token/cancel`.
 *
 * The token is a 256-bit HMAC, so guessing one is not realistic; the limit
 * caps the database reads an abusive client can trigger. Higher than the
 * booking-creation limits because a real customer may reload the page:
 * - Burst: 30 requests / 10 minutes.
 * - Sustained: 200 requests / 24 hours.
 */

export const LINK_BURST_WINDOW_MS = 10 * 60 * 1000;
export const LINK_BURST_LIMIT = 30;

export const LINK_SUSTAINED_WINDOW_MS = 24 * 60 * 60 * 1000;
export const LINK_SUSTAINED_LIMIT = 200;

/** Builds an instance with its own counters (tests inject a clock). */
export function createPublicBookingLinkRateLimit(clock: () => number = Date.now): RequestHandler {
  return createIpRateLimit(
    [
      { windowMs: LINK_BURST_WINDOW_MS, max: LINK_BURST_LIMIT },
      { windowMs: LINK_SUSTAINED_WINDOW_MS, max: LINK_SUSTAINED_LIMIT },
    ],
    clock,
  );
}

/** The production instance, mounted in `routes/public-booking-link.routes.ts`. */
export const publicBookingLinkRateLimit: RequestHandler = createPublicBookingLinkRateLimit();
