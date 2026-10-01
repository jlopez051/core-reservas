import type { Request, Response } from "express";
import type { ApiSuccessResponse } from "@core-reservas/types";
import { financeAnalyticsService, type FinanceAnalyticsDto } from "../services/finance-analytics.service";
import type { SetMonthlyRevenueGoalInput } from "../schemas/finance-analytics.schema";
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

/**
 * `PUT /api/analytics/finance/goal` (Hito 20b, F7). Body already validated
 * by `setMonthlyRevenueGoalSchema`; `tenantId` from `req.auth` only.
 */
export async function setMonthlyRevenueGoal(
  req: Request,
  res: Response<ApiSuccessResponse<{ monthlyRevenueGoal: number | null }>>,
): Promise<void> {
  const { tenantId } = getAuth(req);
  const input = req.body as SetMonthlyRevenueGoalInput;
  const data = await financeAnalyticsService.setMonthlyRevenueGoal(tenantId, input.monthlyRevenueGoal);
  res.status(200).json({ success: true, data });
}

/**
 * `GET /api/analytics/finance/export?from=YYYY-MM-DD&to=YYYY-MM-DD`
 * (Hito 20b, F10). Responds with a CSV attachment instead of the JSON
 * envelope; errors still go through the global JSON error handler.
 * `no-store`: the file holds the tenant's revenue and must not sit in a
 * shared cache.
 */
export async function exportFinanceCsv(req: Request, res: Response): Promise<void> {
  const { tenantId } = getAuth(req);
  const from = parseRequiredStringQueryParam(req, "from");
  const to = parseRequiredStringQueryParam(req, "to");
  const file = await financeAnalyticsService.exportBookingsCsv(tenantId, from, to);
  res
    .status(200)
    .set({
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file.fileName}"`,
      "Cache-Control": "no-store",
    })
    .send(file.csv);
}

function parseRequiredStringQueryParam(req: Request, key: string): string {
  const raw = req.query[key];
  if (typeof raw !== "string" || raw.length === 0) {
    throw new ValidationError(`Query parameter '${key}' is required and must be a single string.`);
  }
  return raw;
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
