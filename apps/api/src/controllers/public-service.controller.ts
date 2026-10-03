import type { Request, Response } from "express";
import type { ApiSuccessResponse } from "@core-reservas/types";
import { serviceRepository } from "../repositories/service.repository";
import { requirePublicTenant } from "../middleware/resolve-public-tenant";

/** Public DTO for `GET /api/public/tenants/:slug/services` (Hito 8, Fase
 * 1). `id` IS exposed here (unlike the Tenant's own internal id) — Fase 2's
 * future booking-write endpoint will need it to reference a `Service`.
 * `price` is Prisma's `Decimal` type, serialized to a numeric string by its
 * own `toJSON` when `res.json` stringifies it — same as every other
 * `Service`-returning endpoint in this codebase already does. */
export interface PublicServiceDto {
  id: string;
  name: string;
  durationMin: number;
  price: unknown;
  /** Hito 23b: the service's own description and photo (`Service.description`/`imageUrl`, Hito 23a). */
  description: string | null;
  imageUrl: string | null;
}

/**
 * GET /api/public/tenants/:slug/services — public, unauthenticated.
 * `req.publicTenant` is populated by `middleware/resolve-public-tenant.ts`
 * (mounted in `public-service.routes.ts`). Reuses
 * `serviceRepository.findMany` UNCHANGED — it already excludes
 * `isActive: false` rows by default.
 */
export async function listPublicServices(
  req: Request,
  res: Response<ApiSuccessResponse<PublicServiceDto[]>>,
): Promise<void> {
  const tenant = requirePublicTenant(req);

  const services = await serviceRepository.findMany({ tenantId: tenant.id });
  const dto: PublicServiceDto[] = services.map((service) => ({
    id: service.id,
    name: service.name,
    durationMin: service.durationMin,
    price: service.price,
    description: service.description,
    imageUrl: service.imageUrl,
  }));

  res.status(200).json({ success: true, data: dto });
}
