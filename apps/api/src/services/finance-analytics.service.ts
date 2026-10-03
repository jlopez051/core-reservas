import { financeAnalyticsRepository } from "../repositories/finance-analytics.repository";
import type { Prisma } from "@prisma/client";
import { tenantRepository } from "../repositories/tenant.repository";
import { productRepository } from "../repositories/product.repository";
import {
  computeBookingIncomeWindows,
  computeProductKpis,
  computeProductRanking,
  computeProductRevenueTrend,
  type ProductKpis,
  type ProductRankingEntry,
} from "../validation/product-insights.rules";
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
import {
  EXPORT_MAX_RANGE_DAYS,
  MONTHLY_REVENUE_GOAL_CONFIG_KEY,
  buildBookingsCsv,
  computeDemandHeatmap,
  computeMonthForecast,
  computeOccupancy,
  computeRevenueTrend,
  parseIsoDateKey,
  rangeLengthDays,
  readMonthlyRevenueGoal,
  type DemandHeatmap,
  type MonthForecast,
  type Occupancy,
  type RevenueTrend,
  type TenantCalendar,
} from "../validation/finance-insights.rules";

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
  /** Hito 20b (`docs/hitos/20b_finanzas_mercado_propuesta.md`, Parte A),
   * bucketed by the tenant's local calendar. */
  insights: {
    occupancy: Occupancy;
    demandHeatmap: DemandHeatmap;
    revenueTrend: RevenueTrend;
    monthForecast: MonthForecast;
  };
  /** Hito 23a: product sales, kept apart from bookings so every booking
   * metric above keeps its meaning. */
  products: {
    kpis: ProductKpis;
    /** `COMPLETED` booking income over the same windows, for "peso de productos". */
    bookingIncome: { current: number; previous: number };
    ranking: { windowDays: number; entries: ProductRankingEntry[] };
    revenueTrend: RevenueTrend;
  };
}

/** `GET /api/analytics/finance/export` result: file name and CSV body. */
export interface FinanceExportFile {
  fileName: string;
  csv: string;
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

    const [bookings, customers, activeServices, activeResources, sales] = await Promise.all([
      financeAnalyticsRepository.findBookingRecords(tenantId),
      financeAnalyticsRepository.findCustomerRecords(tenantId),
      financeAnalyticsRepository.findActiveServices(tenantId),
      financeAnalyticsRepository.findActiveResources(tenantId),
      productRepository.findSales(tenantId),
    ]);

    const now = new Date();
    const calendar: TenantCalendar = { timeZone: tenant.timezone, businessHours: tenant.businessHours };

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
      insights: {
        occupancy: computeOccupancy(bookings, activeResources, calendar, now),
        demandHeatmap: computeDemandHeatmap(bookings, calendar, now),
        revenueTrend: computeRevenueTrend(bookings, calendar, now),
        monthForecast: computeMonthForecast(bookings, calendar, now, readMonthlyRevenueGoal(tenant.configJson)),
      },
      products: buildProductsBlock(bookings, sales, calendar, now),
    };
  },

  /**
   * F7: sets (or clears, with `null`) the tenant's monthly revenue goal in
   * `Tenant.configJson.monthlyRevenueGoal`. Merges into a COPY of the current
   * `configJson`, so `mood` and any other key survive (same approach as
   * `tenant.service.ts#updateTenantBranding`). Last write wins on concurrent
   * edits of `configJson`, same accepted tradeoff as that method.
   *
   * @param tenantId - The acting `TENANT_ADMIN`'s own tenant (from `req.auth`).
   * @param monthlyRevenueGoal - Positive amount in the tenant's currency, or `null`.
   * @returns The goal now stored.
   */
  async setMonthlyRevenueGoal(tenantId: string, monthlyRevenueGoal: number | null): Promise<{ monthlyRevenueGoal: number | null }> {
    if (monthlyRevenueGoal !== null && !(Number.isFinite(monthlyRevenueGoal) && monthlyRevenueGoal > 0)) {
      throw new ValidationError("monthlyRevenueGoal must be a positive number or null.");
    }
    const tenant = await tenantRepository.findById(tenantId);
    if (!tenant) {
      throw new NotFoundError(`Tenant '${tenantId}' not found.`);
    }
    const current =
      tenant.configJson !== null && typeof tenant.configJson === "object" && !Array.isArray(tenant.configJson)
        ? (tenant.configJson as Record<string, Prisma.JsonValue>)
        : {};
    const { [MONTHLY_REVENUE_GOAL_CONFIG_KEY]: _previous, ...rest } = current;
    const configJson = (
      monthlyRevenueGoal === null ? rest : { ...rest, [MONTHLY_REVENUE_GOAL_CONFIG_KEY]: monthlyRevenueGoal }
    ) as Prisma.InputJsonValue;
    const updated = await tenantRepository.update(tenantId, { configJson });
    return { monthlyRevenueGoal: readMonthlyRevenueGoal(updated.configJson) };
  },

  /**
   * F10: bookings between two local dates (inclusive) as a CSV for the
   * accountant. No customer data in the file (see `buildBookingsCsv`).
   *
   * @param from - `YYYY-MM-DD`, local to `Tenant.timezone`.
   * @param to - `YYYY-MM-DD`, inclusive, not before `from`.
   * @throws ValidationError on malformed dates, `to < from`, or a range
   *   longer than {@link EXPORT_MAX_RANGE_DAYS} days.
   */
  async exportBookingsCsv(tenantId: string, from: string, to: string): Promise<FinanceExportFile> {
    const fromKey = parseIsoDateKey(from);
    const toKey = parseIsoDateKey(to);
    if (fromKey === null || toKey === null) {
      throw new ValidationError("Query parameters 'from' and 'to' must be valid dates in YYYY-MM-DD format.");
    }
    if (toKey < fromKey) {
      throw new ValidationError("Query parameter 'to' must not be before 'from'.");
    }
    const range = { fromKey, toKey };
    if (rangeLengthDays(range) > EXPORT_MAX_RANGE_DAYS) {
      throw new ValidationError(`The export range cannot exceed ${EXPORT_MAX_RANGE_DAYS} days.`);
    }

    const tenant = await tenantRepository.findById(tenantId);
    if (!tenant) {
      throw new NotFoundError(`Tenant '${tenantId}' not found.`);
    }

    // UTC bounds widened by one day on each side cover any IANA offset
    // (max ±14 h); `buildBookingsCsv` trims to the exact local dates.
    const dayMs = 24 * 60 * 60 * 1000;
    const lowerBound = new Date(Date.parse(`${from}T00:00:00.000Z`) - dayMs);
    const upperBound = new Date(Date.parse(`${to}T00:00:00.000Z`) + 2 * dayMs);
    const [rows, productRows] = await Promise.all([
      financeAnalyticsRepository.findExportRows(tenantId, lowerBound, upperBound),
      productRepository.findExportRows(tenantId, lowerBound, upperBound),
    ]);

    return {
      fileName: `reservas_${from}_${to}.csv`,
      csv: buildBookingsCsv(rows, range, tenant.timezone, tenant.currencyCode, productRows),
    };
  },
};

/**
 * Hito 23a: the "Productos" block of Finanzas. Booking income over the SAME
 * windows as the product KPIs comes along so the panel can show the weight
 * of products in the total without mixing the two series anywhere else.
 */
function buildProductsBlock(
  bookings: Parameters<typeof computeBookingIncomeWindows>[0],
  sales: Parameters<typeof computeProductKpis>[0],
  calendar: TenantCalendar,
  now: Date,
): FinanceAnalyticsDto["products"] {
  const kpis = computeProductKpis(sales, calendar, now);
  return {
    kpis,
    bookingIncome: computeBookingIncomeWindows(bookings, calendar, now, kpis.windowDays),
    ranking: computeProductRanking(sales, now),
    revenueTrend: computeProductRevenueTrend(sales, calendar, now),
  };
}
