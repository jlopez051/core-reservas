import type { Request, Response } from "express";
import type { Service } from "@prisma/client";
import type { ApiSuccessResponse } from "@core-reservas/types";
import { serviceService } from "../services/service.service";
import { serviceInsightsService, type ServiceInsightsDto } from "../services/service-insights.service";
import type { CreateServiceInput, UpdateServiceInput } from "../schemas/service.schema";
import { ValidationError } from "../errors/domain-error";
import { getAuth } from "../utils/request-auth";

/**
 * HTTP mapping for `/api/services`. Delegates all business logic to
 * `service.service.ts` and responds using the shared `ApiResponse` envelope
 * from `@core-reservas/types`. Request bodies have already been validated
 * and typed by `validateBody` (see `service.routes.ts`) before reaching
 * these handlers.
 *
 * Hito 5: `tenantId` is ALWAYS taken from `req.auth.tenantId` (populated by
 * `middleware/authenticate.ts`), never from the client's body/query — see
 * `service.routes.ts` for the `authenticate`/`authorize` chain.
 */

/** POST /api/services */
export async function createService(req: Request, res: Response<ApiSuccessResponse<Service>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const input = req.body as CreateServiceInput;
  const service = await serviceService.createService(tenantId, input);
  res.status(201).json({ success: true, data: service });
}

/** GET /api/services — scoped to the authenticated operator's own tenant. */
export async function listServices(req: Request, res: Response<ApiSuccessResponse<Service[]>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const services = await serviceService.listServices(tenantId);
  res.status(200).json({ success: true, data: services });
}

/** GET /api/services/:id — 404 if the id belongs to another tenant. */
export async function getServiceById(req: Request, res: Response<ApiSuccessResponse<Service>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const service = await serviceService.getServiceById(tenantId, getIdParam(req));
  res.status(200).json({ success: true, data: service });
}

/** PATCH /api/services/:id — 404 if the id belongs to another tenant. */
export async function updateService(req: Request, res: Response<ApiSuccessResponse<Service>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const input = req.body as UpdateServiceInput;
  const service = await serviceService.updateService(tenantId, getIdParam(req), input);
  res.status(200).json({ success: true, data: service });
}

/** DELETE /api/services/:id — soft-delete (sets isActive=false, row is kept). */
export async function softDeleteService(req: Request, res: Response<ApiSuccessResponse<Service>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const service = await serviceService.softDeleteService(tenantId, getIdParam(req));
  res.status(200).json({ success: true, data: service });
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

/** GET /api/services/:id/insights (Hito 23a) — 404 if the id belongs to another tenant. */
export async function getServiceInsights(req: Request, res: Response<ApiSuccessResponse<ServiceInsightsDto>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const data = await serviceInsightsService.getServiceInsights(tenantId, getIdParam(req));
  res.status(200).json({ success: true, data });
}
