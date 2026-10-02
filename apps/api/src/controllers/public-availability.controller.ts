import type { Request, Response } from "express";
import type { ApiSuccessResponse, PublicAvailabilityDto } from "@core-reservas/types";
import { requirePublicTenant } from "../middleware/resolve-public-tenant";
import { ValidationError } from "../errors/domain-error";
import { publicAvailabilityQuerySchema } from "../schemas/public-availability.schema";
import { publicAvailabilityService } from "../services/public-availability.service";

/**
 * GET /api/public/tenants/:slug/availability?resourceId=&date=YYYY-MM-DD —
 * public, unauthenticated (Hito 22a). Returns the merged busy intervals of
 * one resource around one local day; see `services/public-availability.service.ts`.
 */
export async function getPublicAvailability(
  req: Request,
  res: Response<ApiSuccessResponse<PublicAvailabilityDto>>,
): Promise<void> {
  const tenant = requirePublicTenant(req);
  const parsed = publicAvailabilityQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid query.");
  }
  const data = await publicAvailabilityService.getAvailability(tenant, parsed.data);
  res.set("Cache-Control", "no-store");
  res.status(200).json({ success: true, data });
}
