import type { FinanceProducts } from "./product";
/**
 * Hand-picked DTOs mirroring `GET /api/analytics/finance`'s JSON shape
 * (`apps/api/src/services/finance-analytics.service.ts#FinanceAnalyticsDto`
 * and the pure calculators in `apps/api/src/validation/finance-analytics.rules.ts`
 * it composes). Same "hand-picked, not 1:1 with Prisma" convention as every
 * other `types/*.ts` DTO in this app (see `types/tenant.ts`'s doc comment).
 *
 * `apps/api` and `apps/web` do not share runtime code across the process
 * boundary (see `apps/web/CLAUDE.md`, "Zona horaria" section) — this file
 * MUST be kept in sync by hand with the backend shape if either changes.
 */

export interface FinancePeriodAmount {
  amount: number;
  bookingCount: number;
}

export interface FinanceRevenueProjection {
  confirmedNext7Days: FinancePeriodAmount;
  confirmedNext30Days: FinancePeriodAmount;
  completedLast30Days: FinancePeriodAmount;
  /** Revenue lost to "No presentado" in the same 30 days (Hito 20f). */
  noShowLast30Days: FinancePeriodAmount;
}

export type FinanceMatrixTier = "alto" | "bajo" | "sin_datos";

export interface FinanceServiceMatrixEntry {
  serviceId: string;
  serviceName: string;
  completedCount: number;
  /** "Ingreso generado (COMPLETED)" — never "rentabilidad"/"margen": the
   * schema has no cost field at any level (see `16d` §2). This DTO field
   * name must never be relabeled to imply profit in the UI. */
  incomeGenerated: number;
  volumeTier: FinanceMatrixTier;
  incomeTier: FinanceMatrixTier;
}

export interface FinanceServiceMatrix {
  windowDays: number;
  services: FinanceServiceMatrixEntry[];
}

export interface FinanceRecurrence {
  windowDays: number;
  status: "insufficient_data" | "ok";
  customersWithActivity: number;
  recurringCustomers: number;
  recurrenceRate: number | null;
  newCustomers: number;
}

export type FinanceChurnLevel = "yellow" | "red";

export interface FinanceCustomerChurnAlert {
  userId: string;
  name: string;
  daysInactive: number;
  level: FinanceChurnLevel;
}

export interface FinanceCustomerChurn {
  windowDays: number;
  yellowThresholdDays: number;
  redThresholdDays: number;
  yellowCount: number;
  redCount: number;
  alerts: FinanceCustomerChurnAlert[];
}

export interface FinanceActivityVariation {
  periodDays: number;
  currentPeriodCompleted: number;
  previousPeriodCompleted: number;
  status: "insufficient_data" | "ok";
  variationPct: number | null;
  alertLevel: "none" | "alert" | null;
}

export interface FinanceTenantActivityChurn {
  week: FinanceActivityVariation;
  month: FinanceActivityVariation;
}

// --- Hito 20b (`docs/hitos/20b_finanzas_mercado_propuesta.md`) --------------
// Mirrors `apps/api/src/validation/finance-insights.rules.ts`.

export type FinanceWeekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface FinanceOccupancyByWeekday {
  weekday: FinanceWeekday;
  availableHours: number;
  bookedHours: number;
  occupancyRate: number | null;
}

export interface FinanceOccupancyByResource {
  resourceId: string;
  resourceName: string;
  bookedHours: number;
  occupancyRate: number | null;
  incomeGenerated: number;
}

export interface FinanceOccupancy {
  windowDays: number;
  status: "ok" | "no_business_hours" | "no_resources";
  availableHours: number;
  bookedHours: number;
  occupancyRate: number | null;
  incomeGenerated: number;
  incomePerAvailableHour: number | null;
  byWeekday: FinanceOccupancyByWeekday[];
  byResource: FinanceOccupancyByResource[];
}

export interface FinanceDemandHeatmap {
  windowDays: number;
  fromHour: number;
  toHour: number;
  totalBookings: number;
  maxCount: number;
  rows: { weekday: FinanceWeekday; counts: number[] }[];
}

export interface FinanceRevenueMonthPoint {
  month: string;
  amount: number;
  bookingCount: number;
  previousYearAmount: number | null;
  isCurrent: boolean;
}

export interface FinanceRevenueWeekPoint {
  weekStart: string;
  amount: number;
  bookingCount: number;
  isCurrent: boolean;
}

export interface FinanceRevenueTrend {
  months: FinanceRevenueMonthPoint[];
  weeks: FinanceRevenueWeekPoint[];
}

export type FinanceGoalPace = "ahead" | "on_track" | "behind";

export interface FinanceMonthForecast {
  month: string;
  daysInMonth: number;
  dayOfMonth: number;
  elapsedFraction: number;
  realized: FinancePeriodAmount;
  onBooks: FinancePeriodAmount;
  pickup: { status: "ok" | "insufficient_data"; monthsUsed: number; amount: number | null };
  forecast: number;
  goal: {
    monthlyRevenueGoal: number | null;
    progressRate: number | null;
    forecastRate: number | null;
    pace: FinanceGoalPace | null;
  };
}

export interface FinanceInsights {
  occupancy: FinanceOccupancy;
  demandHeatmap: FinanceDemandHeatmap;
  revenueTrend: FinanceRevenueTrend;
  monthForecast: FinanceMonthForecast;
}

export interface FinanceAnalyticsDto {
  currencyCode: string;
  generatedAt: string;
  revenueProjection: FinanceRevenueProjection;
  serviceMatrix: FinanceServiceMatrix;
  recurrence: FinanceRecurrence;
  churn: {
    customers: FinanceCustomerChurn;
    tenantActivity: FinanceTenantActivityChurn;
  };
  insights: FinanceInsights;
  /** Hito 23a: product sales, kept apart from the booking metrics. */
  products: FinanceProducts;
}
