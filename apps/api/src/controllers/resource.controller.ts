import type { Request, Response } from "express";
import type { Resource, ResourceTimeOff } from "@prisma/client";
import type { ApiSuccessResponse } from "@core-reservas/types";
import { resourceService, type CreatedTimeOff, type ResourceWithServices } from "../services/resource.service";
import type { CreateResourceInput, CreateTimeOffInput, UpdateResourceInput } from "../schemas/resource.schema";
import { ValidationError } from "../errors/domain-error";
import { getAuth } from "../utils/request-auth";

/**
 * HTTP mapping for `/api/resources`. Delegates all business logic to
 * `resource.service.ts` and responds using the shared `ApiResponse` envelope
 * from `@core-reservas/types`. Request bodies have already been validated
 * and typed by `validateBody` (see `resource.routes.ts`) before reaching
 * these handlers.
 *
 * Express 5's router forwards rejected promises from async handlers to the
 * global error handler automatically, so no manual try/catch is needed
 * here — thrown `DomainError`s from the service are mapped to the correct
 * HTTP status by `src/middleware/error-handler.ts`.
 *
 * Hito 5: `tenantId` is ALWAYS taken from `req.auth.tenantId` (populated by
 * `middleware/authenticate.ts`), never from the client's body/query — see
 * `resource.routes.ts` for the `authenticate`/`authorize` chain.
 */

/** POST /api/resources */
export async function createResource(req: Request, res: Response<ApiSuccessResponse<ResourceWithServices>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const input = req.body as CreateResourceInput;
  const resource = await resourceService.createResource(tenantId, input);
  res.status(201).json({ success: true, data: resource });
}

/** GET /api/resources — scoped to the authenticated operator's own tenant. */
export async function listResources(req: Request, res: Response<ApiSuccessResponse<ResourceWithServices[]>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const resources = await resourceService.listResources(tenantId);
  res.status(200).json({ success: true, data: resources });
}

/** GET /api/resources/:id — 404 if the id belongs to another tenant. */
export async function getResourceById(req: Request, res: Response<ApiSuccessResponse<ResourceWithServices>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const resource = await resourceService.getResourceById(tenantId, getIdParam(req));
  res.status(200).json({ success: true, data: resource });
}

/** PATCH /api/resources/:id — 404 if the id belongs to another tenant. */
export async function updateResource(req: Request, res: Response<ApiSuccessResponse<ResourceWithServices>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const input = req.body as UpdateResourceInput;
  const resource = await resourceService.updateResource(tenantId, getIdParam(req), input);
  res.status(200).json({ success: true, data: resource });
}

/** DELETE /api/resources/:id — soft-delete (sets isActive=false, row is kept). */
export async function softDeleteResource(req: Request, res: Response<ApiSuccessResponse<Resource>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const resource = await resourceService.softDeleteResource(tenantId, getIdParam(req));
  res.status(200).json({ success: true, data: resource });
}

/** GET /api/resources/:id/time-off — Hito 21c, both roles. */
export async function listTimeOffs(req: Request, res: Response<ApiSuccessResponse<ResourceTimeOff[]>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const timeOffs = await resourceService.listTimeOffs(tenantId, getIdParam(req));
  res.status(200).json({ success: true, data: timeOffs });
}

/** POST /api/resources/:id/time-off — Hito 21c, `TENANT_ADMIN`. */
export async function createTimeOff(req: Request, res: Response<ApiSuccessResponse<CreatedTimeOff>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const input = req.body as CreateTimeOffInput;
  const created = await resourceService.createTimeOff(tenantId, getIdParam(req), input);
  res.status(201).json({ success: true, data: created });
}

/** DELETE /api/resources/:id/time-off/:timeOffId — Hito 21c, `TENANT_ADMIN`. */
export async function deleteTimeOff(req: Request, res: Response<ApiSuccessResponse<{ id: string }>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const { timeOffId } = req.params;
  if (typeof timeOffId !== "string" || timeOffId.length === 0) {
    throw new ValidationError("A single, non-empty 'timeOffId' path parameter is required.");
  }
  await resourceService.deleteTimeOff(tenantId, getIdParam(req), timeOffId);
  res.status(200).json({ success: true, data: { id: timeOffId } });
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
