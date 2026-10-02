import type { Request, Response } from "express";
import type { ApiSuccessResponse, ManagedBookingDto } from "@core-reservas/types";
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
