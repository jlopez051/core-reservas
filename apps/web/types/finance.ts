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
}
