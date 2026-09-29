import type { Request, Response } from "express";
import type { Tenant } from "@prisma/client";
import type { ApiSuccessResponse } from "@core-reservas/types";
import { tenantService } from "../services/tenant.service";
import type { CreateTenantInput, UpdateTenantBrandingInput, UpdateTenantInput } from "../schemas/tenant.schema";
import { NotFoundError, ValidationError } from "../errors/domain-error";
import { getAuth } from "../utils/request-auth";

/**
 * HTTP mapping for `/api/tenants`. Delegates all business logic to
 * `tenant.service.ts` and responds using the shared `ApiResponse` envelope
 * from `@core-reservas/types`. Request bodies have already been validated
 * and typed by `validateBody` (see `tenant.routes.ts`) before reaching
 * these handlers.
 *
 * Express 5's router forwards rejected promises from async handlers to the
 * global error handler automatically, so no manual try/catch is needed
 * here — thrown `DomainError`s from the service are mapped to the correct
 * HTTP status by `src/middleware/error-handler.ts`.
 */

/** POST /api/tenants */
export async function createTenant(req: Request, res: Response<ApiSuccessResponse<Tenant>>): Promise<void> {
  const input = req.body as CreateTenantInput;
  const tenant = await tenantService.createTenant(input);
  res.status(201).json({ success: true, data: tenant });
}

/** GET /api/tenants */
export async function listTenants(_req: Request, res: Response<ApiSuccessResponse<Tenant[]>>): Promise<void> {
  const tenants = await tenantService.listTenants();
  res.status(200).json({ success: true, data: tenants });
}

/**
 * GET /api/tenants/:id — Hito 5: requires `authenticate` (any Operator
 * role, see `tenant.routes.ts`); `:id` must match the caller's own
 * `req.auth.tenantId`, otherwise `404` (same "don't leak cross-tenant
 * existence" pattern as `Booking` in Hito 4) — an Operator can only ever
 * read their own tenant's details, never another tenant's.
 */
export async function getTenantById(req: Request, res: Response<ApiSuccessResponse<Tenant>>): Promise<void> {
  const { tenantId: authTenantId } = getAuth(req);
  const id = getIdParam(req);

  if (id !== authTenantId) {
    throw new NotFoundError(`Tenant '${id}' not found.`);
  }

  const tenant = await tenantService.getTenantById(id);
  res.status(200).json({ success: true, data: tenant });
}

/** PATCH /api/tenants/:id */
export async function updateTenant(req: Request, res: Response<ApiSuccessResponse<Tenant>>): Promise<void> {
  const input = req.body as UpdateTenantInput;
  const tenant = await tenantService.updateTenant(getIdParam(req), input);
  res.status(200).json({ success: true, data: tenant });
}

/**
 * PATCH /api/tenants/:id/branding — Hito 7, Tanda 3, Fase 6; extended in
 * Hito 17 (gate 4.1 approved) to also accept `coverImageUrl`/
 * `currencyCode`. Lets a `TENANT_ADMIN` self-serve edit their OWN tenant's
 * visual branding + currency (`logoUrl`/`coverImageUrl`/`primaryColor`/
 * `secondaryColor`/`currencyCode` ONLY — `updateTenantBrandingSchema` is
 * `.strict()` and rejects anything else with `400`, see
 * `tenant.schema.ts`). `:id` must match the caller's own
 * `req.auth.tenantId`, otherwise `404` — EXACT same "don't leak
 * cross-tenant existence, never 403" pattern `getTenantById` already uses
 * above (never reveals whether a *different* tenant id exists). This is a
 * separate route/handler from the platform-managed `PATCH
 * /api/tenants/:id` below, which is untouched by this addition.
 */
export async function updateTenantBranding(req: Request, res: Response<ApiSuccessResponse<Tenant>>): Promise<void> {
  const { tenantId: authTenantId } = getAuth(req);
  const id = getIdParam(req);

  if (id !== authTenantId) {
    throw new NotFoundError(`Tenant '${id}' not found.`);
  }

  const input = req.body as UpdateTenantBrandingInput;
  const tenant = await tenantService.updateTenantBranding(id, input);
  res.status(200).json({ success: true, data: tenant });
}

/** DELETE /api/tenants/:id — soft-delete (sets isActive=false, row is kept). */
export async function softDeleteTenant(req: Request, res: Response<ApiSuccessResponse<Tenant>>): Promise<void> {
  const tenant = await tenantService.softDeleteTenant(getIdParam(req));
  res.status(200).json({ success: true, data: tenant });
}

/**
 * Narrows `req.params.id` to a plain string. Express's route params are
 * typed `string | string[]` to account for repeatable path segments
 * (e.g. `:id*`), which none of these routes use — a `:id[]` value here
 * would indicate a malformed request, so it is rejected as a 400 rather
 * than silently coerced.
 */
function getIdParam(req: Request): string {
  const { id } = req.params;
  if (typeof id !== "string" || id.length === 0) {
    throw new ValidationError("A single, non-empty 'id' path parameter is required.");
  }
  return id;
}
