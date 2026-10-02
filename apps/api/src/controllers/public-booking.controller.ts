import type { Request, Response } from "express";
import type { ApiSuccessResponse } from "@core-reservas/types";
import { publicBookingService, type PublicBookingResult } from "../services/public-booking.service";
import { requirePublicTenant } from "../middleware/resolve-public-tenant";
import type { CreatePublicBookingInput } from "../schemas/public-booking.schema";

/**
 * POST /api/public/tenants/:slug/bookings — public, unauthenticated (Hito
 * 8, Fase 2). `req.publicTenant` is populated by
 * `middleware/resolve-public-tenant.ts` (reused unchanged); the request
 * body has already been validated and typed by `validateBody` against
 * `createPublicBookingSchema` (see `routes/public-booking.routes.ts`)
 * before this handler runs.
 *
 * The response body is deliberately `{status: "PENDING", manageToken}` and
 * NOTHING else (Hito 22a added the signed token of the customer's booking
 * link) — no `resourceId`/`serviceId` echo. This
 * is required so a genuine success is byte-for-byte indistinguishable from
 * the honeypot's fake success (appsec finding, see
 * `services/public-booking.service.ts`'s class-level doc comment):
 * an attacker probing this endpoint must never be able to tell the two
 * apart from the response alone.
 */
export async function createPublicBooking(
  req: Request,
  res: Response<ApiSuccessResponse<PublicBookingResult>>,
): Promise<void> {
  const tenant = requirePublicTenant(req);
  const input = req.body as CreatePublicBookingInput;

  const result = await publicBookingService.createPublicBooking(tenant, input);

  res.status(201).json({ success: true, data: result });
}
