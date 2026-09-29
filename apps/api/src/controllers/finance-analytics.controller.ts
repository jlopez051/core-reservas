import type { Request, Response } from "express";
import type { ApiSuccessResponse } from "@core-reservas/types";
import { financeAnalyticsService, type FinanceAnalyticsDto } from "../services/finance-analytics.service";
import { ValidationError } from "../errors/domain-error";
import { getAuth } from "../utils/request-auth";

/**
 * HTTP mapping for `GET /api/analytics/finance`. Same conventions as
 * `booking.controller.ts`: `tenantId` is ALWAYS read from `req.auth`
 * (populated by `middleware/authenticate.ts`), never from a query/body
 * param — an Operator can only ever see their OWN tenant's analytics, by
 * construction, not by a runtime check. Express 5 forwards a rejected
 * promise to the global error handler automatically, so no manual
 * try/catch is needed here.
 */
export async function getFinanceAnalytics(
  req: Request,
  res: Response<ApiSuccessResponse<FinanceAnalyticsDto>>,
): Promise<void> {
  const { tenantId } = getAuth(req);
  const recurrenceWindowDays = parseOptionalIntQueryParam(req, "recurrenceWindowDays");
  const data = await financeAnalyticsService.getFinanceAnalytics(tenantId, recurrenceWindowDays);
  res.status(200).json({ success: true, data });
}

/** Parses `?recurrenceWindowDays=` (metric 3's window, `16d` §3: "debe ser
 * configurable" — never a magic number the client can't override) into a
 * number, or `undefined` if omitted (the service then falls back to
 * `DEFAULT_RECURRENCE_WINDOW_DAYS`). Range/integer validation happens in
 * the service layer (same split as `booking.controller.ts`'s query
 * parsing vs. `booking.service.ts`'s business-rule checks). */
function parseOptionalIntQueryParam(req: Request, key: string): number | undefined {
  const raw = req.query[key];
  if (raw === undefined) {
    return undefined;
  }
  if (typeof raw !== "string" || raw.length === 0) {
    throw new ValidationError(`Query parameter '${key}' must be a single, non-empty string.`);
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    throw new ValidationError(`Query parameter '${key}' must be a valid number.`);
  }
  return parsed;
}
