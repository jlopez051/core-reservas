import { Router } from "express";
import { exportFinanceCsv, getFinanceAnalytics, setMonthlyRevenueGoal } from "../controllers/finance-analytics.controller";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { validateBody } from "../middleware/validate";
import { setMonthlyRevenueGoalSchema } from "../schemas/finance-analytics.schema";

/**
 * `/api/analytics/finance` (Hito 17b, `docs/hitos/16d_finanzas_analytics_spec.md`)
 * — the 4 aggregated metrics of the "Finanzas" panel for the AUTHENTICATED
 * Operator's own `Tenant`. `authenticate` + `authorize` is the exact same
 * gate every other `/api/*` route behind an Operator session already uses
 * (`booking.routes.ts`, `resource.routes.ts`, ...) — this is NOT a public
 * endpoint, so it does not trip the root `CLAUDE.md` §4 approval gate for
 * "exponer nuevos endpoints públicos" (that gate is about UNauthenticated
 * surfaces, see `routes/public-*.routes.ts` for what those look like).
 *
 * ONE endpoint for all 4 metrics (not 4 separate ones): they share the same
 * source data (every `Booking` of the tenant, see
 * `repositories/finance-analytics.repository.ts`) and the same auth/RBAC —
 * splitting them would mean either 4 round trips from the Finanzas page on
 * every load, or 4 routes duplicating the same repository fetch. A single
 * response also keeps `currencyCode` (needed by every monetary field) in
 * exactly one place. See `docs/hitos/17c_finanzas_panel.md` for the full
 * reasoning and the tradeoff this accepts (a future per-metric polling need
 * would have to split this up again).
 *
 * Both `Operator` roles can read this (`TENANT_ADMIN`/`TENANT_STAFF`), same
 * as `GET /api/bookings` — it's read-only analytics, not a
 * `TENANT_ADMIN`-only management action like `POST/PATCH/DELETE
 * /api/resources`.
 */
export const financeAnalyticsRouter = Router();

financeAnalyticsRouter.get(
  "/api/analytics/finance",
  authenticate,
  authorize("TENANT_ADMIN", "TENANT_STAFF"),
  getFinanceAnalytics,
);

/**
 * Hito 20b (`docs/hitos/20b_finanzas_mercado_propuesta.md`), same
 * `authenticate` + `authorize` chain as above, so neither is public:
 *
 * - `PUT /api/analytics/finance/goal` (F7): `TENANT_ADMIN` only, like every
 *   other write to the tenant's own settings (`PATCH /api/tenants/:id/branding`).
 * - `GET /api/analytics/finance/export` (F10): CSV for the accountant. Both
 *   roles, same as the JSON analytics it summarises.
 */
financeAnalyticsRouter.put(
  "/api/analytics/finance/goal",
  authenticate,
  authorize("TENANT_ADMIN"),
  validateBody(setMonthlyRevenueGoalSchema),
  setMonthlyRevenueGoal,
);

financeAnalyticsRouter.get(
  "/api/analytics/finance/export",
  authenticate,
  authorize("TENANT_ADMIN", "TENANT_STAFF"),
  exportFinanceCsv,
);
