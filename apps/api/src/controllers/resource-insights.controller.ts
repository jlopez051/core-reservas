import type { Request, Response } from "express";
import type { ApiSuccessResponse } from "@core-reservas/types";
import {
  resourceInsightsService,
  type ResourceInsightsDto,
  type ResourceSummariesDto,
} from "../services/resource-insights.service";
import { ValidationError } from "../errors/domain-error";
import { getAuth } from "../utils/request-auth";

/**
 * HTTP mapping for the resource sheet (Hito 21b). `tenantId` always from
 * `req.auth`; Express 5 forwards rejected promises to the global error handler.
 */

/** GET /api/resources/insights */
export async function getResourceSummaries(req: Request, res: Response<ApiSuccessResponse<ResourceSummariesDto>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const data = await resourceInsightsService.getResourceSummaries(tenantId);
  res.status(200).json({ success: true, data });
}

/** GET /api/resources/:id/insights — 404 if the id belongs to another tenant. */
export async function getResourceInsights(req: Request, res: Response<ApiSuccessResponse<ResourceInsightsDto>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const { id } = req.params;
  if (typeof id !== "string" || id.length === 0) {
    throw new ValidationError("A single, non-empty 'id' path parameter is required.");
  }
  const data = await resourceInsightsService.getResourceInsights(tenantId, id);
  res.status(200).json({ success: true, data });
}
