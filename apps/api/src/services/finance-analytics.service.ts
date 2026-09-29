import { financeAnalyticsRepository } from "../repositories/finance-analytics.repository";
import { tenantRepository } from "../repositories/tenant.repository";
import { NotFoundError, ValidationError } from "../errors/domain-error";
import {
  DEFAULT_RECURRENCE_WINDOW_DAYS,
  SERVICE_MATRIX_WINDOW_DAYS,
  computeCustomerChurnAlerts,
  computeRecurrence,
  computeRevenueProjection,
  computeServiceMatrix,
  computeTenantActivityChurn,
  type CustomerChurn,
  type Recurrence,
  type RevenueProjection,
  type ServiceMatrix,
  type TenantActivityChurn,
} from "../validation/finance-analytics.rules";

/** Full response shape of `GET /api/analytics/finance` — the 4 metrics of
 * `docs/hitos/16d_finanzas_analytics_spec.md` in ONE payload (see this
 * endpoint's doc comment in `routes/finance-analytics.routes.ts` for why a
 * single endpoint, not 4). `currencyCode` rides along here (rather than
 * requiring the frontend to make a second request to `GET /api/tenants/:id`)
 * because every monetary field in this response needs it to format
 * correctly — see `docs/hitos/17c_finanzas_panel.md`. */
export interface FinanceAnalyticsDto {
  currencyCode: string;
  generatedAt: string;
  revenueProjection: RevenueProjection;
  serviceMatrix: ServiceMatrix;
  recurrence: Recurrence;
  churn: {
    customers: CustomerChurn;
    tenantActivity: TenantActivityChurn;
  };
}

const MIN_RECURRENCE_WINDOW_DAYS = 1;
const MAX_RECURRENCE_WINDOW_DAYS = 365;

/**
 * Business logic for the "Finanzas" panel. Framework-agnostic (no Express),
 * same shape as every other `*.service.ts` in this codebase: fetches
 * tenant-scoped raw rows from the repository layer, hands them to the pure
 * calculators in `validation/finance-analytics.rules.ts`, and returns one
 * DTO. Never receives a `Booking`/`User`/`Service` row from anywhere the
 * caller doesn't already own — `tenantId` is always the AUTHENTICATED
 * Operator's own tenant (`finance-analytics.controller.ts` reads it from
 * `req.auth`, never from a query/body param).
 */
export const financeAnalyticsService = {
  async getFinanceAnalytics(tenantId: string, recurrenceWindowDaysInput?: number): Promise<FinanceAnalyticsDto> {
    const recurrenceWindowDays = recurrenceWindowDaysInput ?? DEFAULT_RECURRENCE_WINDOW_DAYS;
    if (
      !Number.isInteger(recurrenceWindowDays) ||
      recurrenceWindowDays < MIN_RECURRENCE_WINDOW_DAYS ||
      recurrenceWindowDays > MAX_RECURRENCE_WINDOW_DAYS
    ) {
      throw new ValidationError(
        `Query parameter 'recurrenceWindowDays' must be an integer between ${MIN_RECURRENCE_WINDOW_DAYS} and ${MAX_RECURRENCE_WINDOW_DAYS}.`,
      );
    }

    // `tenantRepository` read-only reuse (see `finance-analytics.repository.ts`'s
    // doc comment) — the only thing this needs from `Tenant` is its
    // `currencyCode`; the 404 branch below should be unreachable in
    // practice (an authenticated Operator's `tenantId` always resolves),
    // but is kept for the same defense-in-depth reason `getAuth` fails
    // safe in `utils/request-auth.ts`.
    const tenant = await tenantRepository.findById(tenantId);
    if (!tenant) {
      throw new NotFoundError(`Tenant '${tenantId}' not found.`);
    }

    const [bookings, customers, activeServices] = await Promise.all([
      financeAnalyticsRepository.findBookingRecords(tenantId),
      financeAnalyticsRepository.findCustomerRecords(tenantId),
      financeAnalyticsRepository.findActiveServices(tenantId),
    ]);

    const now = new Date();

    return {
      currencyCode: tenant.currencyCode,
      generatedAt: now.toISOString(),
      revenueProjection: computeRevenueProjection(bookings, now),
      serviceMatrix: computeServiceMatrix(bookings, activeServices, now, SERVICE_MATRIX_WINDOW_DAYS),
      recurrence: computeRecurrence(bookings, now, recurrenceWindowDays),
      churn: {
        customers: computeCustomerChurnAlerts(bookings, customers, now, recurrenceWindowDays),
        tenantActivity: computeTenantActivityChurn(bookings, now),
      },
    };
  },
};
