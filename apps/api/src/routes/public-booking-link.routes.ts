import { Router } from "express";
import { cancelManagedBooking, getManagedBooking } from "../controllers/public-booking-link.controller";
import { publicBookingLinkRateLimit } from "../middleware/public-booking-link-rate-limit";

/**
 * The customer's booking link (Hito 22a; gates 4.3 + 4.4 approved by the
 * founder on 2026-10-02). Public by design: no `authenticate`/`authorize`;
 * the HMAC-signed `:token` (`utils/booking-link-token.ts`) is the credential.
 *
 * Order: rate limit first (no DB access), then the controller, whose service
 * verifies the token before any database read. No request body is read.
 */
export const publicBookingLinkRouter = Router();

publicBookingLinkRouter.get("/api/public/bookings/:token", publicBookingLinkRateLimit, getManagedBooking);
publicBookingLinkRouter.post("/api/public/bookings/:token/cancel", publicBookingLinkRateLimit, cancelManagedBooking);
