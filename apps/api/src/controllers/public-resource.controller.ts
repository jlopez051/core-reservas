import type { Request, Response } from "express";
import type { ApiSuccessResponse } from "@core-reservas/types";
import { resourceRepository } from "../repositories/resource.repository";
import { resourceAvailabilityRepository } from "../repositories/resource-availability.repository";
import { effectiveWeeklyHours, type WeeklyHours } from "../validation/resource-availability.rules";
import { requirePublicTenant } from "../middleware/resolve-public-tenant";

/** Public DTO for `GET /api/public/tenants/:slug/resources` (Hito 8, Fase
 * 1). `id` IS exposed here (unlike the Tenant's own internal id) — Fase 2's
 * future booking-write endpoint will need it to reference a `Resource`. */
export interface PublicResourceDto {
  id: string;
  name: string;
  /** Hito 21c: services it offers; `null` = every service. */
  serviceIds: string[] | null;
  /** Hito 21c: bookable hours (business hours ∩ own hours); `null` = the
   * business hours. Time off is never exposed: the portal learns about it
   * only as `409 RESOURCE_UNAVAILABLE` on submit. */
  workingHours: WeeklyHours | null;
}

/**
 * GET /api/public/tenants/:slug/resources — public, unauthenticated.
 * `req.publicTenant` is populated by `middleware/resolve-public-tenant.ts`
 * (mounted in `public-resource.routes.ts`). Reuses
 * `resourceRepository.findMany` UNCHANGED — it already excludes
 * `isActive: false` rows by default. This public route intentionally does
 * NOT expose an `includeInactive` parameter (unlike nothing — the internal
 * `/api/resources` list doesn't expose one either; this route simply never
 * forwards any such option to the repository call).
 */
export async function listPublicResources(
  req: Request,
  res: Response<ApiSuccessResponse<PublicResourceDto[]>>,
): Promise<void> {
  const tenant = requirePublicTenant(req);

  const [resources, offered] = await Promise.all([
    resourceRepository.findMany({ tenantId: tenant.id }),
    resourceAvailabilityRepository.findOfferedServiceIdsOfTenant(tenant.id),
  ]);
  const dto: PublicResourceDto[] = resources.map((resource) => ({
    id: resource.id,
    name: resource.name,
    serviceIds: offered.get(resource.id) ?? null,
    workingHours: resource.workingHours === null ? null : effectiveWeeklyHours(tenant.businessHours, resource.workingHours),
  }));

  res.status(200).json({ success: true, data: dto });
}
