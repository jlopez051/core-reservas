import type { Request, Response } from "express";
import type { ApiSuccessResponse, ManagedBookingDto, ManagedBookingRescheduleResult } from "@core-reservas/types";
import type { RescheduleManagedBookingInput } from "../schemas/public-booking-link.schema";
import { publicBookingManageService } from "../services/public-booking-manage.service";

/** The `:token` path segment; Express always sets it on these routes. */
function tokenParam(req: Request): string {
  const token = req.params.token;
  return typeof token === "string" ? token : "";
}

/**
 * GET /api/public/bookings/:token — public, unauthenticated (Hito 22a). The
 * signed token is the only credential; any invalid, expired or unknown token
 * answers the same `404`. The token is never logged.
 */
export async function getManagedBooking(
  req: Request,
  res: Response<ApiSuccessResponse<ManagedBookingDto>>,
): Promise<void> {
  const data = await publicBookingManageService.getManagedBooking(tokenParam(req));
  res.status(200).json({ success: true, data });
}

/**
 * POST /api/public/bookings/:token/cancel — public, unauthenticated (Hito
 * 22a). Cancels the booking while the customer is inside the cancellation
 * window; `409 CANCEL_NOT_ALLOWED` otherwise. Returns the updated booking.
 */
export async function cancelManagedBooking(
  req: Request,
  res: Response<ApiSuccessResponse<ManagedBookingDto>>,
): Promise<void> {
  const data = await publicBookingManageService.cancelManagedBooking(tokenParam(req));
  res.status(200).json({ success: true, data });
}

/**
 * POST /api/public/bookings/:token/whatsapp-opt-out — public, unauthenticated (WhatsApp fase 1, gate 4.4 approved
 * 2026-10-04). No body. Stops WhatsApp notices for the customer of this booking; returns the booking. Idempotent.
 */
export async function optOutManagedBookingWhatsApp(
  req: Request,
  res: Response<ApiSuccessResponse<ManagedBookingDto>>,
): Promise<void> {
  const data = await publicBookingManageService.optOutOfWhatsApp(tokenParam(req));
  res.status(200).json({ success: true, data });
}

/**
 * POST /api/public/bookings/:token/reschedule — public, unauthenticated (Hito
 * 26d, gate 4.4 approved 2026-10-04). Body `{ startTime }`. Moves the booking
 * back to `PENDING` at the new time and returns it with its new link token;
 * `409 RESCHEDULE_NOT_ALLOWED` past the 24 h window.
 */
export async function rescheduleManagedBooking(
  req: Request,
  res: Response<ApiSuccessResponse<ManagedBookingRescheduleResult>>,
): Promise<void> {
  const input = req.body as RescheduleManagedBookingInput;
  const data = await publicBookingManageService.rescheduleManagedBooking(tokenParam(req), input);
  res.status(200).json({ success: true, data });
}
