import type { Weekday } from "./business-hours.rules";
import {
  computeDemandHeatmap,
  computeRevenueTrend,
  type DemandHeatmap,
  type TenantCalendar,
} from "./finance-insights.rules";
import type { CrmBookingRecord, CrmCustomerStats } from "./crm.rules";

/**
 * Pure analytics of ONE customer for the profile's "Resumen" and "Análisis"
 * tabs (Hito 20g, `docs/hitos/20g_ficha_cliente_analitica_propuesta.md`,
 * approved by the founder on 2026-10-02). Same "pure rule + test" pattern as
 * `crm.rules.ts`: plain, tenant-scoped data in, a `now` the caller controls.
 *
 * Single source of truth with Finanzas: the monthly series and the weekday ×
 * hour grid are computed by `computeRevenueTrend` / `computeDemandHeatmap`
 * over this customer's bookings, so the profile and Finanzas bucket by the
 * same local calendar and never disagree on what a "month" or an "hour" is.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_HOUR = 60 * 60 * 1000;
const DAYS_PER_YEAR = 365;

/** The 12-month value estimate needs this many visits (decision 2 of `20g` §5):
 * with fewer, the "pace" is one or two gaps and the number is noise. */
export const CRM_ESTIMATE_MIN_VISITS = 3;
/** Window of the habits grid: a customer visits far less often than the
 * whole business, so the year instead of Finanzas' 90 days. */
export const CRM_HABITS_WINDOW_DAYS = 365;
/** Below this many bookings in the window, no "preferred day/band" is named. */
export const CRM_HABITS_MIN_BOOKINGS = 3;
/** "Gasta más que el X %" needs at least this many customers with visits
 * (the customer included); a percentile of 3 people says nothing. */
export const CRM_COMPARISON_MIN_CUSTOMERS = 5;

/** Time-of-day bands for "franja preferida", local hours, `to` exclusive. */
export const CRM_DAY_BANDS = [
  { key: "morning", fromHour: 0, toHour: 12 },
  { key: "midday", fromHour: 12, toHour: 15 },
  { key: "afternoon", fromHour: 15, toHour: 20 },
  { key: "evening", fromHour: 20, toHour: 24 },
] as const;
export type CrmDayBand = (typeof CRM_DAY_BANDS)[number]["key"];

// --- Output shapes ----------------------------------------------------------

/**
 * "Próxima visita esperada": last visit + the customer's own mean gap.
 * - `booked`: they already have an upcoming booking (`nextBookingAt`).
 * - `on_time` / `late`: compared with their own pace, not a fixed threshold.
 * - `unknown`: fewer than 2 visit dates, so there is no pace yet.
 */
export interface CrmExpectedVisit {
  status: "booked" | "on_time" | "late" | "unknown";
  expectedAt: Date | null;
  /** Whole days until `expectedAt` (`on_time` only). */
  daysUntil: number | null;
  /** Whole days past `expectedAt` (`late` only). */
  daysLate: number | null;
}

export interface CrmSpendComparison {
  /** Customers with at least one visit, this one included. */
  customersCompared: number;
  /** Share (0..1) of the OTHER customers with visits who spent strictly
   * less. `null` without visits or below {@link CRM_COMPARISON_MIN_CUSTOMERS}. */
  spendPercentile: number | null;
  /** Mean ticket of every `COMPLETED` booking in the business. */
  businessAverageTicket: number | null;
  /** `(own - business) / business`; `null` when either side is missing. */
  ticketDifferenceRate: number | null;
}

export interface CrmMonthPoint {
  /** `YYYY-MM`, tenant's local calendar. */
  month: string;
  visits: number;
  amount: number;
  /** Current, still partial month. */
  isCurrent: boolean;
}

export interface CrmShare {
  id: string;
  name: string;
  count: number;
  /** 0..1 of the customer's non-cancelled bookings. */
  share: number;
}

export interface CrmCustomerHabits {
  /** Weekday × local hour, every status but `CANCELLED`, last
   * {@link CRM_HABITS_WINDOW_DAYS} days. Same shape as Finanzas' grid. */
  heatmap: DemandHeatmap;
  preferredWeekday: Weekday | null;
  preferredDayBand: CrmDayBand | null;
  /** Mean days between creating a booking and its start (non-cancelled). */
  averageLeadDays: number | null;
}

export interface CrmServiceMix {
  services: CrmShare[];
  resources: CrmShare[];
  /** The service whose FIRST visit is the most recent; only when the
   * customer has visited for 2+ different services. */
  latestNewService: { id: string; name: string; firstVisitAt: Date } | null;
}

export interface CrmReliability {
  /** Mean hours between cancelling and the appointment, over the
   * `CANCELLED` bookings changed before their start. Approximated with
   * `updatedAt` (no `cancelledAt` column). */
  averageCancellationLeadHours: number | null;
  cancellationsMeasured: number;
}

export interface CrmCustomerInsights {
  spentLast12Months: number;
  /** Mean ticket × visits per year at the customer's pace; an estimate,
   * `null` below {@link CRM_ESTIMATE_MIN_VISITS} visits. */
  estimatedAnnualValue: number | null;
  estimatedVisitsPerYear: number | null;
  expectedVisit: CrmExpectedVisit;
  comparison: CrmSpendComparison;
  /** Last 12 local months, oldest first, current month flagged. */
  months: CrmMonthPoint[];
  habits: CrmCustomerHabits;
  mix: CrmServiceMix;
  reliability: CrmReliability;
}

// --- Helpers ----------------------------------------------------------------

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function mean(values: number[]): number | null {
  return values.length > 0 ? values.reduce((s, v) => s + v, 0) / values.length : null;
}

function shares(entries: { id: string; name: string }[]): CrmShare[] {
  const counts = new Map<string, { id: string; name: string; count: number }>();
  for (const e of entries) {
    const current = counts.get(e.id) ?? { id: e.id, name: e.name, count: 0 };
    current.count += 1;
    counts.set(e.id, current);
  }
  const total = entries.length;
  return [...counts.values()]
    .map((c) => ({ ...c, share: round2(c.count / total) }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "es"));
}

// --- Rules ------------------------------------------------------------------

/**
 * "Próxima visita esperada" from the profile stats (see {@link CrmExpectedVisit}).
 *
 * @param stats Output of `computeCustomerStats` for the same `now`.
 */
export function computeExpectedVisit(
  stats: Pick<CrmCustomerStats, "nextBookingAt" | "lastVisitAt" | "averageDaysBetweenVisits">,
  now: Date,
): CrmExpectedVisit {
  if (stats.nextBookingAt) {
    return { status: "booked", expectedAt: stats.nextBookingAt, daysUntil: null, daysLate: null };
  }
  if (!stats.lastVisitAt || stats.averageDaysBetweenVisits === null) {
    return { status: "unknown", expectedAt: null, daysUntil: null, daysLate: null };
  }
  const expectedAt = new Date(stats.lastVisitAt.getTime() + stats.averageDaysBetweenVisits * MS_PER_DAY);
  const diffMs = now.getTime() - expectedAt.getTime();
  const daysLate = Math.floor(diffMs / MS_PER_DAY);
  if (daysLate >= 1) {
    return { status: "late", expectedAt, daysUntil: null, daysLate };
  }
  return { status: "on_time", expectedAt, daysUntil: Math.max(0, Math.ceil(-diffMs / MS_PER_DAY)), daysLate: null };
}

/**
 * Compares one customer's all-time `COMPLETED` spend and mean ticket with
 * the rest of the business (decision 4 of `20g` §5).
 *
 * @param bookingsByUser The WHOLE tenant's bookings grouped by user
 *   (`groupBookingsByUser`), so the ranking covers every customer.
 * @param userId The customer being compared.
 */
export function computeSpendComparison(
  bookingsByUser: Map<string, CrmBookingRecord[]>,
  userId: string,
): CrmSpendComparison {
  const spentByUser = new Map<string, { spent: number; visits: number }>();
  let businessSpent = 0;
  let businessVisits = 0;
  for (const [id, list] of bookingsByUser) {
    const completed = list.filter((b) => b.status === "COMPLETED");
    if (completed.length === 0) continue;
    const spent = completed.reduce((s, b) => s + b.price, 0);
    spentByUser.set(id, { spent, visits: completed.length });
    businessSpent += spent;
    businessVisits += completed.length;
  }

  const businessAverageTicket = businessVisits > 0 ? round2(businessSpent / businessVisits) : null;
  const own = spentByUser.get(userId);
  const customersCompared = spentByUser.size;
  if (!own) {
    return { customersCompared, spendPercentile: null, businessAverageTicket, ticketDifferenceRate: null };
  }

  const ownTicket = own.spent / own.visits;
  const ticketDifferenceRate =
    businessAverageTicket !== null && businessAverageTicket > 0
      ? round2((ownTicket - businessSpent / businessVisits) / (businessSpent / businessVisits))
      : null;

  let spendPercentile: number | null = null;
  if (customersCompared >= CRM_COMPARISON_MIN_CUSTOMERS) {
    let below = 0;
    for (const [id, entry] of spentByUser) {
      if (id !== userId && entry.spent < own.spent) below += 1;
    }
    spendPercentile = round2(below / (customersCompared - 1));
  }
  return { customersCompared, spendPercentile, businessAverageTicket, ticketDifferenceRate };
}

/**
 * Preferred weekday and time band from a habits grid. `null` for both
 * below {@link CRM_HABITS_MIN_BOOKINGS}; ties go to the earliest day/band.
 */
export function computePreferences(heatmap: DemandHeatmap): {
  preferredWeekday: Weekday | null;
  preferredDayBand: CrmDayBand | null;
} {
  if (heatmap.totalBookings < CRM_HABITS_MIN_BOOKINGS) {
    return { preferredWeekday: null, preferredDayBand: null };
  }
  let preferredWeekday: Weekday | null = null;
  let bestDay = 0;
  for (const row of heatmap.rows) {
    const total = row.counts.reduce((s, c) => s + c, 0);
    if (total > bestDay) {
      bestDay = total;
      preferredWeekday = row.weekday;
    }
  }

  const byBand = new Map<CrmDayBand, number>(CRM_DAY_BANDS.map((b) => [b.key, 0]));
  for (const row of heatmap.rows) {
    row.counts.forEach((count, index) => {
      const hour = heatmap.fromHour + index;
      const band = CRM_DAY_BANDS.find((b) => hour >= b.fromHour && hour < b.toHour);
      if (band) byBand.set(band.key, (byBand.get(band.key) ?? 0) + count);
    });
  }
  let preferredDayBand: CrmDayBand | null = null;
  let bestBand = 0;
  for (const band of CRM_DAY_BANDS) {
    const total = byBand.get(band.key) ?? 0;
    if (total > bestBand) {
      bestBand = total;
      preferredDayBand = band.key;
    }
  }
  return { preferredWeekday, preferredDayBand };
}

/**
 * Service/resource mix of one customer and the latest service they tried
 * for the first time. Shares count non-cancelled bookings, the same base
 * as `topService`/`topResource` in `computeCustomerStats`.
 */
export function computeServiceMix(bookings: CrmBookingRecord[]): CrmServiceMix {
  const notCancelled = bookings.filter((b) => b.status !== "CANCELLED");
  const firstVisit = new Map<string, { id: string; name: string; firstVisitAt: Date }>();
  for (const b of bookings) {
    if (b.status !== "COMPLETED") continue;
    const current = firstVisit.get(b.serviceId);
    if (!current || b.startTime < current.firstVisitAt) {
      firstVisit.set(b.serviceId, { id: b.serviceId, name: b.serviceName, firstVisitAt: b.startTime });
    }
  }
  let latestNewService: CrmServiceMix["latestNewService"] = null;
  if (firstVisit.size >= 2) {
    for (const entry of firstVisit.values()) {
      if (!latestNewService || entry.firstVisitAt > latestNewService.firstVisitAt) latestNewService = entry;
    }
  }
  return {
    services: shares(notCancelled.map((b) => ({ id: b.serviceId, name: b.serviceName }))),
    resources: shares(notCancelled.map((b) => ({ id: b.resourceId, name: b.resourceName }))),
    latestNewService,
  };
}

/** Mean booking lead time in days (non-cancelled, created before start). */
export function computeAverageLeadDays(bookings: CrmBookingRecord[]): number | null {
  const leads = bookings
    .filter((b) => b.status !== "CANCELLED" && b.startTime >= b.createdAt)
    .map((b) => (b.startTime.getTime() - b.createdAt.getTime()) / MS_PER_DAY);
  const avg = mean(leads);
  return avg === null ? null : round1(avg);
}

/** See {@link CrmReliability}. */
export function computeReliability(bookings: CrmBookingRecord[]): CrmReliability {
  const leads = bookings
    .filter((b) => b.status === "CANCELLED" && b.updatedAt <= b.startTime)
    .map((b) => (b.startTime.getTime() - b.updatedAt.getTime()) / MS_PER_HOUR);
  const avg = mean(leads);
  return { averageCancellationLeadHours: avg === null ? null : round1(avg), cancellationsMeasured: leads.length };
}

/**
 * All the analytics of the profile's "Resumen" and "Análisis" tabs.
 *
 * @param own ONLY this customer's bookings.
 * @param stats `computeCustomerStats(customer, own, now)`.
 * @param bookingsByUser The whole tenant's bookings grouped by user (comparison).
 * @param calendar Tenant time zone and opening hours (local buckets).
 * @param now Reference instant.
 */
export function computeCustomerInsights(input: {
  userId: string;
  own: CrmBookingRecord[];
  stats: CrmCustomerStats;
  bookingsByUser: Map<string, CrmBookingRecord[]>;
  calendar: TenantCalendar;
  now: Date;
}): CrmCustomerInsights {
  const { userId, own, stats, bookingsByUser, calendar, now } = input;

  const yearAgo = now.getTime() - DAYS_PER_YEAR * MS_PER_DAY;
  const spentLast12Months = round2(
    own
      .filter((b) => b.status === "COMPLETED" && b.startTime.getTime() >= yearAgo && b.startTime < now)
      .reduce((s, b) => s + b.price, 0),
  );

  let estimatedVisitsPerYear: number | null = null;
  let estimatedAnnualValue: number | null = null;
  if (
    stats.visitCount >= CRM_ESTIMATE_MIN_VISITS &&
    stats.averageDaysBetweenVisits !== null &&
    stats.averageDaysBetweenVisits > 0 &&
    stats.averageTicket !== null
  ) {
    const perYear = DAYS_PER_YEAR / stats.averageDaysBetweenVisits;
    estimatedVisitsPerYear = round1(perYear);
    estimatedAnnualValue = round2(stats.averageTicket * perYear);
  }

  const months = computeRevenueTrend(own, calendar, now).months.map((m) => ({
    month: m.month,
    visits: m.bookingCount,
    amount: m.amount,
    isCurrent: m.isCurrent,
  }));

  const heatmap = computeDemandHeatmap(own, calendar, now, CRM_HABITS_WINDOW_DAYS);

  return {
    spentLast12Months,
    estimatedAnnualValue,
    estimatedVisitsPerYear,
    expectedVisit: computeExpectedVisit(stats, now),
    comparison: computeSpendComparison(bookingsByUser, userId),
    months,
    habits: { heatmap, ...computePreferences(heatmap), averageLeadDays: computeAverageLeadDays(own) },
    mix: computeServiceMix(own),
    reliability: computeReliability(own),
  };
}
