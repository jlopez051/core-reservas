import type { Request, Response } from "express";
import type { ApiSuccessResponse } from "@core-reservas/types";
import { requirePublicTenant } from "../middleware/resolve-public-tenant";

/**
 * Public branding DTO for `GET /api/public/tenants/:slug` (Hito 8, Fase 1).
 * Deliberately narrower than the full `Tenant` Prisma model:
 * - NEVER the internal `id` — the public portal always addresses a tenant
 *   by `:slug` in the URL, never its UUID (Fase 2's future booking-write
 *   endpoint will still only ever see the slug at this layer).
 * - NEVER `whatsappNumber` or `configJson` — platform/internal data, not
 *   public branding.
 * - NEVER `isActive`/`createdAt`/`updatedAt` — internal bookkeeping fields
 *   with no reason to be public.
 */
export interface PublicTenantDto {
  slug: string;
  name: string;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  timezone: string;
  businessHours: unknown;
}

/**
 * GET /api/public/tenants/:slug — public, unauthenticated (Hito 8, Fase 1).
 * `req.publicTenant` is populated by `middleware/resolve-public-tenant.ts`
 * (mounted in `public-tenant.routes.ts`), which has already mapped both
 * "tenant doesn't exist" and "tenant is deactivated" to the same generic
 * `404` before this handler ever runs. Maps the full `Tenant` row down to
 * exactly the {@link PublicTenantDto} shape — see that type's doc for what
 * is (and isn't) exposed.
 */
export function getPublicTenant(req: Request, res: Response<ApiSuccessResponse<PublicTenantDto>>): void {
  const tenant = requirePublicTenant(req);

  const dto: PublicTenantDto = {
    slug: tenant.slug,
    name: tenant.name,
    logoUrl: tenant.logoUrl,
    primaryColor: tenant.primaryColor,
    secondaryColor: tenant.secondaryColor,
    timezone: tenant.timezone,
    businessHours: tenant.businessHours,
  };

  res.status(200).json({ success: true, data: dto });
}
