import { Router } from "express";
import {
  cancelManagedBooking,
  getManagedBooking,
  optOutManagedBookingWhatsApp,
  rescheduleManagedBooking,
} from "../controllers/public-booking-link.controller";
import { publicBookingLinkRateLimit } from "../middleware/public-booking-link-rate-limit";
import { validateBody } from "../middleware/validate";
import { rescheduleManagedBookingSchema } from "../schemas/public-booking-link.schema";

/**
 * The customer's booking link (Hito 22a; gates 4.3 + 4.4 approved by the
 * founder on 2026-10-02). Public by design: no `authenticate`/`authorize`;
 * the HMAC-signed `:token` (`utils/booking-link-token.ts`) is the credential.
 *
 * Order: rate limit first (no DB access), then the controller, whose service
 * verifies the token before any database read. Only the reschedule route
 * (Hito 26d) reads a body, validated before the controller. The WhatsApp
 * opt-out (WhatsApp fase 1, gate 4.4 approved on 2026-10-04) has no body and
 * can only withdraw a consent.
 */
export const publicBookingLinkRouter = Router();

publicBookingLinkRouter.get("/api/public/bookings/:token", publicBookingLinkRateLimit, getManagedBooking);
publicBookingLinkRouter.post("/api/public/bookings/:token/cancel", publicBookingLinkRateLimit, cancelManagedBooking);
publicBookingLinkRouter.post("/api/public/bookings/:token/whatsapp-opt-out", publicBookingLinkRateLimit, optOutManagedBookingWhatsApp);
publicBookingLinkRouter.post(
  "/api/public/bookings/:token/reschedule",
  publicBookingLinkRateLimit,
  validateBody(rescheduleManagedBookingSchema),
  rescheduleManagedBooking,
);
