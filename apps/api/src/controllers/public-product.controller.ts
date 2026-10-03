import type { Request, Response } from "express";
import type { ApiSuccessResponse } from "@core-reservas/types";
import { productRepository } from "../repositories/product.repository";
import { requirePublicTenant } from "../middleware/resolve-public-tenant";

/** Public DTO for `GET /api/public/tenants/:slug/products` (Hito 23b, gate 4.4 approved by the founder on
 * 2026-10-03). Only what the business shows in its shop window: never sales, units, revenue or dates.
 * `price` is Prisma's `Decimal`, serialized to a numeric string by its own `toJSON` (same as services). */
export interface PublicProductDto {
  id: string;
  name: string;
  description: string | null;
  price: unknown;
  imageUrl: string | null;
}

/**
 * GET /api/public/tenants/:slug/products — public, unauthenticated, read-only. `req.publicTenant` comes from
 * `middleware/resolve-public-tenant.ts` (404 for an unknown or deactivated slug). Lists ONLY active products
 * (`productRepository.findActive`, scoped by `tenantId`): a product the business switched off never leaves the API.
 */
export async function listPublicProducts(req: Request, res: Response<ApiSuccessResponse<PublicProductDto[]>>): Promise<void> {
  const tenant = requirePublicTenant(req);

  const products = await productRepository.findActive(tenant.id);
  const dto: PublicProductDto[] = products.map((product) => ({
    id: product.id,
    name: product.name,
    description: product.description,
    price: product.price,
    imageUrl: product.imageUrl,
  }));

  res.status(200).json({ success: true, data: dto });
}
