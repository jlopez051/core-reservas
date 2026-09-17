import type { Request, Response } from "express";
import type { ApiSuccessResponse } from "@core-reservas/types";
import type { HealthStatus } from "../types";
import { getHealthStatus } from "../services/health.service";

/**
 * GET /health
 *
 * Trivial liveness probe for the API process. Not a business endpoint:
 * no tenant data, no auth, no side effects. Used by uptime checks and by
 * local development to confirm the server booted.
 *
 * @param _req - unused Express request.
 * @param res - Express response; replies with a standardized envelope
 *   containing {@link HealthStatus}.
 */
export function getHealth(_req: Request, res: Response<ApiSuccessResponse<HealthStatus>>): void {
  const body: ApiSuccessResponse<HealthStatus> = {
    success: true,
    data: getHealthStatus(),
  };
  res.status(200).json(body);
}
