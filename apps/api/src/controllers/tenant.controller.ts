import type { Request, Response } from "express";
import type { Tenant } from "@prisma/client";
import type {
  ApiSuccessResponse,
  BusinessClosure,
  LandingConfig,
  TenantLegalInfo,
  TenantWhatsAppSettingsDto,
} from "@core-reservas/types";
import { tenantService } from "../services/tenant.service";
import type { CreateTenantInput, UpdateTenantBrandingInput, UpdateTenantInput } from "../schemas/tenant.schema";
import type { LandingConfigInput } from "../schemas/landing.schema";
import type { TenantLegalInput } from "../schemas/legal.schema";
import type { TenantClosuresInput } from "../schemas/closures.schema";
import type { TenantProfileInput } from "../schemas/tenant-profile.schema";
import type { TenantWhatsAppAdminInput, TenantWhatsAppNumberInput } from "../schemas/whatsapp.schema";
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

/**
 * GET /api/tenants/:id/landing — Hito 20d. `TENANT_ADMIN` only (see
 * `tenant.routes.ts`). Returns the stored landing config (or the default
 * unpublished one). Same "`:id` must be the caller's own tenant, else `404`"
 * rule as {@link updateTenantBranding}.
 */
export async function getTenantLanding(req: Request, res: Response<ApiSuccessResponse<LandingConfig>>): Promise<void> {
  const id = getOwnTenantIdParam(req);
  const landing = await tenantService.getLanding(id);
  res.status(200).json({ success: true, data: landing });
}

/**
 * PATCH /api/tenants/:id/landing — Hito 20d. `TENANT_ADMIN` only. Body is the
 * WHOLE {@link LandingConfig}, validated by
 * `schemas/landing.schema.ts#landingConfigSchema` (`.strict()`, length
 * limits, `https://` URLs only). Responds with the stored config.
 */
export async function updateTenantLanding(
  req: Request,
  res: Response<ApiSuccessResponse<LandingConfig>>,
): Promise<void> {
  const id = getOwnTenantIdParam(req);
  const landing = await tenantService.updateLanding(id, req.body as LandingConfigInput);
  res.status(200).json({ success: true, data: landing });
}

/**
 * GET /api/tenants/:id/legal — Hito 22a. `TENANT_ADMIN` only. The business's
 * legal identity for the portal's data-protection notice (all `null` if unset).
 */
export async function getTenantLegal(req: Request, res: Response<ApiSuccessResponse<TenantLegalInfo>>): Promise<void> {
  const id = getOwnTenantIdParam(req);
  const legal = await tenantService.getLegal(id);
  res.status(200).json({ success: true, data: legal });
}

/**
 * PATCH /api/tenants/:id/legal — Hito 22a. `TENANT_ADMIN` only. Body is the WHOLE
 * {@link TenantLegalInfo}, validated by `schemas/legal.schema.ts#tenantLegalSchema`.
 */
export async function updateTenantLegal(req: Request, res: Response<ApiSuccessResponse<TenantLegalInfo>>): Promise<void> {
  const id = getOwnTenantIdParam(req);
  const legal = await tenantService.updateLegal(id, req.body as TenantLegalInput);
  res.status(200).json({ success: true, data: legal });
}

/**
 * GET /api/tenants/:id/closures — Hito 25a (F7). `TENANT_ADMIN` only. The periods the business is closed.
 */
export async function getTenantClosures(req: Request, res: Response<ApiSuccessResponse<{ closures: BusinessClosure[] }>>): Promise<void> {
  const id = getOwnTenantIdParam(req);
  const closures = await tenantService.getClosures(id);
  res.status(200).json({ success: true, data: { closures } });
}

/**
 * PATCH /api/tenants/:id/closures — Hito 25a (F7). `TENANT_ADMIN` only. Body is the WHOLE list
 * (`{ closures }`), validated and sorted by `schemas/closures.schema.ts#tenantClosuresSchema`.
 */
export async function updateTenantClosures(req: Request, res: Response<ApiSuccessResponse<{ closures: BusinessClosure[] }>>): Promise<void> {
  const id = getOwnTenantIdParam(req);
  const closures = await tenantService.updateClosures(id, (req.body as TenantClosuresInput).closures);
  res.status(200).json({ success: true, data: { closures } });
}

/**
 * PATCH /api/tenants/:id/profile — Hito 26b. `TENANT_ADMIN` only, own tenant.
 * Body `{ name, businessHours }`
 * (`schemas/tenant-profile.schema.ts`); returns the updated tenant.
 */
export async function updateTenantProfile(req: Request, res: Response<ApiSuccessResponse<Tenant>>): Promise<void> {
  const id = getOwnTenantIdParam(req);
  const tenant = await tenantService.updateProfile(id, req.body as TenantProfileInput);
  res.status(200).json({ success: true, data: tenant });
}

/** GET /api/tenants/:id/whatsapp — WhatsApp fase 1, PR 3. `TENANT_ADMIN` only, own tenant. */
export async function getTenantWhatsApp(req: Request, res: Response<ApiSuccessResponse<TenantWhatsAppSettingsDto>>): Promise<void> {
  const settings = await tenantService.getWhatsAppSettings(getOwnTenantIdParam(req));
  res.status(200).json({ success: true, data: settings });
}

/** PATCH /api/tenants/:id/whatsapp — WhatsApp fase 1, PR 3. `TENANT_ADMIN` only, own tenant. Body `{ enabled, countryCode }`. */
export async function updateTenantWhatsApp(req: Request, res: Response<ApiSuccessResponse<TenantWhatsAppSettingsDto>>): Promise<void> {
  const settings = await tenantService.updateWhatsAppSettings(getOwnTenantIdParam(req), req.body as TenantWhatsAppAdminInput);
  res.status(200).json({ success: true, data: settings });
}

/** PATCH /api/tenants/:id/whatsapp-number — WhatsApp fase 1, PR 3. Platform key only. Body `{ phoneNumberId }`. */
export async function updateTenantWhatsAppNumber(
  req: Request,
  res: Response<ApiSuccessResponse<TenantWhatsAppSettingsDto>>,
): Promise<void> {
  const settings = await tenantService.updateWhatsAppNumber(getIdParam(req), (req.body as TenantWhatsAppNumberInput).phoneNumberId);
  res.status(200).json({ success: true, data: settings });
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

/** `:id` narrowed with {@link getIdParam} AND checked against the caller's
 * own `req.auth.tenantId`; a different tenant is a `404`, never a `403`
 * (same no-leak rule as {@link updateTenantBranding}). */
function getOwnTenantIdParam(req: Request): string {
  const { tenantId: authTenantId } = getAuth(req);
  const id = getIdParam(req);
  if (id !== authTenantId) {
    throw new NotFoundError(`Tenant '${id}' not found.`);
  }
  return id;
}
