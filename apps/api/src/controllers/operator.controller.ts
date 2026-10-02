import type { Request, Response } from "express";
import type { ApiSuccessResponse } from "@core-reservas/types";
import { operatorService, type OperatorActivity, type SafeOperator } from "../services/operator.service";
import type { CreateOperatorInput, UpdateOperatorInput } from "../schemas/operator.schema";
import { ValidationError } from "../errors/domain-error";
import { getAuth } from "../utils/request-auth";

/**
 * HTTP mapping for `/api/operators` (Hito 5). Delegates all business logic
 * to `operator.service.ts` and responds using the shared `ApiResponse`
 * envelope from `@core-reservas/types`. Request bodies have already been
 * validated and typed by `validateBody` (see `operator.routes.ts`); the
 * `authenticate` + `authorize('TENANT_ADMIN')` middleware chain (also
 * `operator.routes.ts`) guarantees `req.auth` is populated with a
 * `TENANT_ADMIN` before any handler here runs.
 *
 * `tenantId` is ALWAYS taken from `req.auth.tenantId` (the authenticated
 * admin's own tenant), never from the request body — see
 * `operator.schema.ts` for why `tenantId` isn't even an accepted input
 * field.
 *
 * No `deleteOperator` handler: Hito 5 ships no `DELETE /api/operators/:id`
 * endpoint (founder decision, same criterion as `User` in Hito 4).
 */

/** POST /api/operators */
export async function createOperator(
  req: Request,
  res: Response<ApiSuccessResponse<SafeOperator>>,
): Promise<void> {
  const { tenantId } = getAuth(req);
  const input = req.body as CreateOperatorInput;
  const operator = await operatorService.createOperator(tenantId, input);
  res.status(201).json({ success: true, data: operator });
}

/** GET /api/operators — scoped to the authenticated admin's own tenant. */
export async function listOperators(
  req: Request,
  res: Response<ApiSuccessResponse<SafeOperator[]>>,
): Promise<void> {
  const { tenantId } = getAuth(req);
  const operators = await operatorService.listOperators(tenantId);
  res.status(200).json({ success: true, data: operators });
}

/** GET /api/operators/:id — 404 if the id belongs to another tenant. */
export async function getOperatorById(
  req: Request,
  res: Response<ApiSuccessResponse<SafeOperator>>,
): Promise<void> {
  const { tenantId } = getAuth(req);
  const operator = await operatorService.getOperatorById(tenantId, getIdParam(req));
  res.status(200).json({ success: true, data: operator });
}

/** GET /api/operators/:id/activity — Hito 21c, admin only like the rest of `/api/operators`. */
export async function getOperatorActivity(
  req: Request,
  res: Response<ApiSuccessResponse<OperatorActivity>>,
): Promise<void> {
  const { tenantId } = getAuth(req);
  const activity = await operatorService.getOperatorActivity(tenantId, getIdParam(req));
  res.status(200).json({ success: true, data: activity });
}

/** PATCH /api/operators/:id — 404 if the id belongs to another tenant. */
export async function updateOperator(
  req: Request,
  res: Response<ApiSuccessResponse<SafeOperator>>,
): Promise<void> {
  const { tenantId } = getAuth(req);
  const input = req.body as UpdateOperatorInput;
  const operator = await operatorService.updateOperator(tenantId, getIdParam(req), input);
  res.status(200).json({ success: true, data: operator });
}

/** Narrows `req.params.id` to a plain string (same helper pattern as the
 * other controllers, e.g. `resource.controller.ts`). */
function getIdParam(req: Request): string {
  const { id } = req.params;
  if (typeof id !== "string" || id.length === 0) {
    throw new ValidationError("A single, non-empty 'id' path parameter is required.");
  }
  return id;
}
