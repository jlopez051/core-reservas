import type { BookingStatus } from "@prisma/client";

/**
 * Pure calculation layer for the "Finanzas" panel (Hito 17b,
 * `docs/hitos/16d_finanzas_analytics_spec.md`). Every function here takes
 * already-fetched, tenant-scoped plain data (never touches Prisma/HTTP) and
 * a `now: Date` the caller controls — same "pure rule + test" pattern as
 * `booking.rules.ts` / `business-hours.rules.ts` / `calendar-range.ts`, so
 * every edge case in `16d` (new tenant, service with zero `COMPLETED`
 * bookings, all bookings outside the recurrence window) is testable with a
 * plain fixture array and no Postgres.
 *
 * `price` on {@link FinanceBookingRecord} is a plain `number`, converted
 * ONCE from Prisma's `Decimal` at the repository boundary
 * (`repositories/finance-analytics.repository.ts`) — nothing below touches
 * Decimal/BigInt arithmetic.
 *
 * Date-window math here is UTC-based (`Date` comparison + a fixed
 * `MS_PER_DAY`), NOT the tenant's local calendar day the way
 * `booking-advance.rules.ts`/`zoned-time.ts` are for booking-creation rules.
 * That precision is not needed for a "trailing N days" analytics window
 * (unlike "is this instant inside the tenant's opening hours today", where a
 * timezone mistake could reject a valid booking) — declared here as a
 * stated approximation, not a silent one (see `docs/hitos/17c_finanzas_panel.md`).
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// --- Metric 1: revenue projection (`16d` §1) -------------------------------

/** "próximos 7 días" / "próximos 30 días" — the spec's own default, shown
 * together, never just one. Named constants, never magic numbers. */
export const REVENUE_PROJECTION_NEAR_DAYS = 7;
export const REVENUE_PROJECTION_MID_DAYS = 30;
/** "Ingreso realizado" trailing window (`16d` §1, complementary metric) —
 * same span as the mid-term projection so the two numbers an Operator reads
 * side by side cover comparable periods. */
export const REALIZED_REVENUE_TRAILING_DAYS = 30;

// --- Metric 3: recurrence (`16d` §3) ---------------------------------------

/** Default recurrence window. The spec is explicit this must be a
 * *configurable* parameter, never a universal constant — this is only the
 * DEFAULT; `finance-analytics.service.ts` accepts an override. */
export const DEFAULT_RECURRENCE_WINDOW_DAYS = 90;

// --- Metric 4a: customer churn (`16d` §4.1) --------------------------------

/** "múltiplo de la ventana de recurrencia" (`16d` §4.1): 2x = amarilla,
 * 3x = roja. Reused verbatim from the recurrence window, never a second,
 * independent magic number. */
export const CHURN_YELLOW_WINDOW_MULTIPLIER = 2;
export const CHURN_RED_WINDOW_MULTIPLIER = 3;
/** Hard cap on how many individual customer alerts the endpoint returns
 * (payload size, not a business rule) — `yellowCount`/`redCount` are always
 * exact; only the `alerts` list itself is capped, worst-overdue first. */
export const CUSTOMER_CHURN_ALERTS_MAX_RESULTS = 50;

// --- Metric 4b: tenant activity churn (`16d` §4.2) -------------------------

export const TENANT_ACTIVITY_WEEK_PERIOD_DAYS = 7;
export const TENANT_ACTIVITY_MONTH_PERIOD_DAYS = 30;
/** Week-over-week is noisier for a small business with few `Resource`s, so
 * its alert threshold is deliberately looser than month-over-month (`16d`
 * §4.2's own reasoning). */
export const TENANT_ACTIVITY_WEEK_ALERT_PCT = -25;
export const TENANT_ACTIVITY_MONTH_ALERT_PCT = -40;
/** Below this many `COMPLETED` bookings in the PREVIOUS period, a percentage
 * variation is not computed at all (`16d` §4.2, "caso especial obligatorio
 * — Tenant nuevo": a 0->1 change must never read as "+∞%"). */
export const TENANT_ACTIVITY_MIN_PREVIOUS_COMPLETED = 5;

// --- Metric 2: service matrix (`16d` §2) -----------------------------------

/** Below this many active `Service`s, "alto/bajo" (above/below median) has
 * nothing meaningful to compare against — every tier reads `"sin_datos"`
 * instead of a lopsided comparison against a single point. */
const SERVICE_MATRIX_MIN_ACTIVE_SERVICES_FOR_TIERS = 2;
/** Trailing window for the popularity/income matrix. Reuses the recurrence
 * default so the two "how healthy is my business" panels talk about the
 * same span unless the Operator has configured a different recurrence
 * window (the matrix is not independently configurable — out of scope for
 * this hito, see `docs/hitos/17c_finanzas_panel.md`, "Pendientes"). */
export const SERVICE_MATRIX_WINDOW_DAYS = DEFAULT_RECURRENCE_WINDOW_DAYS;

// --- Shared input shapes ----------------------------------------------------

/** One `Booking` row, tenant-scoped. `price` is `priceAtBooking` when the
 * booking has one (Hito 20c) and the `Service`'s CURRENT price otherwise
 * (bookings created before that migration), see {@link resolveBookingPrice}. */
export interface FinanceBookingRecord {
  id: string;
  serviceId: string;
  userId: string;
  /** Added in Hito 20b for occupancy by resource (`finance-insights.rules.ts`). */
  resourceId: string;
  status: BookingStatus;
  startTime: Date;
  /** Added in Hito 20b: booked time for occupancy. */
  endTime: Date;
  /** Added in Hito 20b: when the booking entered the agenda, for the month
   * forecast's "pickup" (`finance-insights.rules.ts#computeMonthForecast`). */
  createdAt: Date;
  price: number;
}

export interface FinanceCustomerRecord {
  id: string;
  name: string;
  createdAt: Date;
}

export interface FinanceActiveService {
  id: string;
  name: string;
}

/**
 * Revenue value of one booking (Hito 20c, F8): the price frozen when it was
 * created, or the service's CURRENT price for bookings created before
 * `Booking.priceAtBooking` existed (`NULL` there).
 */
export function resolveBookingPrice(priceAtBooking: number | null, currentServicePrice: number): number {
  return priceAtBooking ?? currentServicePrice;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// --- Metric 1 implementation -------------------------------------------------

export interface PeriodAmount {
  amount: number;
  bookingCount: number;
}

function sumPriceInRange(
  bookings: FinanceBookingRecord[],
  status: BookingStatus,
  from: Date,
  to: Date,
): PeriodAmount {
  const matches = bookings.filter((b) => b.status === status && b.startTime >= from && b.startTime < to);
  return {
    amount: round2(matches.reduce((sum, b) => sum + b.price, 0)),
    bookingCount: matches.length,
  };
}

export interface RevenueProjection {
  confirmedNext7Days: PeriodAmount;
  confirmedNext30Days: PeriodAmount;
  completedLast30Days: PeriodAmount;
  /** Revenue lost to `NO_SHOW` bookings in the same trailing 30 days
   * (Hito 20f, A1): booked, never realized. */
  noShowLast30Days: PeriodAmount;
}

/** Metric 1 (`16d` §1): `CONFIRMED` bookings whose `startTime` falls in
 * `[now, now+N days)`, priced at their `Service`'s current price — plus the
 * complementary "ingreso realizado" (`COMPLETED`, trailing 30 days). */
export function computeRevenueProjection(bookings: FinanceBookingRecord[], now: Date): RevenueProjection {
  const near = new Date(now.getTime() + REVENUE_PROJECTION_NEAR_DAYS * MS_PER_DAY);
  const mid = new Date(now.getTime() + REVENUE_PROJECTION_MID_DAYS * MS_PER_DAY);
  const trailingStart = new Date(now.getTime() - REALIZED_REVENUE_TRAILING_DAYS * MS_PER_DAY);
  return {
    confirmedNext7Days: sumPriceInRange(bookings, "CONFIRMED", now, near),
    confirmedNext30Days: sumPriceInRange(bookings, "CONFIRMED", now, mid),
    completedLast30Days: sumPriceInRange(bookings, "COMPLETED", trailingStart, now),
    noShowLast30Days: sumPriceInRange(bookings, "NO_SHOW", trailingStart, now),
  };
}

// --- Metric 2 implementation -------------------------------------------------

export type MatrixTier = "alto" | "bajo" | "sin_datos";

export interface ServiceMatrixEntry {
  serviceId: string;
  serviceName: string;
  completedCount: number;
  /** "Ingreso generado (COMPLETED)" — NEVER "rentabilidad"/"margen": the
   * schema has no cost field at any level (`16d` §2). Naming this field
   * anything else would be inventing a data point the schema can't back. */
  incomeGenerated: number;
  volumeTier: MatrixTier;
  incomeTier: MatrixTier;
}

export interface ServiceMatrix {
  windowDays: number;
  services: ServiceMatrixEntry[];
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
}

/** Metric 2 (`16d` §2): popularity (volume of `COMPLETED` bookings) and
 * "ingreso generado" (sum of price on those same bookings) per `Service`,
 * over a trailing window, classified against the MEDIAN of the tenant's OWN
 * active services (never a fixed absolute threshold, never another
 * tenant's data — `16d` §2's own multi-tenant isolation requirement).
 * Every active `Service` gets an entry, including one with zero `COMPLETED`
 * bookings in the window (count/income both `0`, tier `"bajo"` unless every
 * other service is also `0`, in which case the whole tenant reads
 * `"sin_datos"` when fewer than 2 active services exist to compare). */
export function computeServiceMatrix(
  bookings: FinanceBookingRecord[],
  activeServices: FinanceActiveService[],
  now: Date,
  windowDays: number = SERVICE_MATRIX_WINDOW_DAYS,
): ServiceMatrix {
  const from = new Date(now.getTime() - windowDays * MS_PER_DAY);
  const completed = bookings.filter((b) => b.status === "COMPLETED" && b.startTime >= from && b.startTime < now);

  const byService = new Map<string, { count: number; income: number }>();
  for (const b of completed) {
    const entry = byService.get(b.serviceId) ?? { count: 0, income: 0 };
    entry.count += 1;
    entry.income += b.price;
    byService.set(b.serviceId, entry);
  }

  const rawEntries = activeServices.map((s) => {
    const agg = byService.get(s.id) ?? { count: 0, income: 0 };
    return {
      serviceId: s.id,
      serviceName: s.name,
      completedCount: agg.count,
      incomeGenerated: round2(agg.income),
    };
  });

  const canCompareTiers = activeServices.length >= SERVICE_MATRIX_MIN_ACTIVE_SERVICES_FOR_TIERS;
  const volumeMedian = canCompareTiers ? median(rawEntries.map((e) => e.completedCount)) : 0;
  const incomeMedian = canCompareTiers ? median(rawEntries.map((e) => e.incomeGenerated)) : 0;

  const services: ServiceMatrixEntry[] = rawEntries.map((e) => ({
    ...e,
    volumeTier: canCompareTiers ? (e.completedCount > volumeMedian ? "alto" : "bajo") : "sin_datos",
    incomeTier: canCompareTiers ? (e.incomeGenerated > incomeMedian ? "alto" : "bajo") : "sin_datos",
  }));

  return { windowDays, services };
}

// --- Metric 3 implementation -------------------------------------------------

export interface Recurrence {
  windowDays: number;
  status: "insufficient_data" | "ok";
  customersWithActivity: number;
  recurringCustomers: number;
  recurrenceRate: number | null;
  newCustomers: number;
}

function utcDateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Metric 3 (`16d` §3): a `User` is "recurrente" if they have `COMPLETED`
 * bookings on >= 2 DISTINCT calendar dates (UTC, see module doc comment)
 * inside the window; "cliente nuevo" if their FIRST-EVER `COMPLETED`
 * booking (checked against ALL-TIME history, not just the window) falls
 * inside it. `status: "insufficient_data"` (never a `0%`) when nobody in
 * the window has any `COMPLETED` booking at all — the honest "Tenant
 * nuevo"/"sin historial" case `16d` §5 requires. */
export function computeRecurrence(
  bookings: FinanceBookingRecord[],
  now: Date,
  windowDays: number = DEFAULT_RECURRENCE_WINDOW_DAYS,
): Recurrence {
  const from = new Date(now.getTime() - windowDays * MS_PER_DAY);
  const completedAll = bookings.filter((b) => b.status === "COMPLETED");
  const completedInWindow = completedAll.filter((b) => b.startTime >= from && b.startTime < now);

  const datesByUser = new Map<string, Set<string>>();
  for (const b of completedInWindow) {
    const set = datesByUser.get(b.userId) ?? new Set<string>();
    set.add(utcDateKey(b.startTime));
    datesByUser.set(b.userId, set);
  }

  const customersWithActivity = datesByUser.size;
  let recurringCustomers = 0;
  for (const dates of datesByUser.values()) {
    if (dates.size >= 2) recurringCustomers += 1;
  }

  const firstCompletedByUser = new Map<string, Date>();
  for (const b of completedAll) {
    const existing = firstCompletedByUser.get(b.userId);
    if (!existing || b.startTime < existing) firstCompletedByUser.set(b.userId, b.startTime);
  }
  let newCustomers = 0;
  for (const first of firstCompletedByUser.values()) {
    if (first >= from && first < now) newCustomers += 1;
  }

  return {
    windowDays,
    status: customersWithActivity === 0 ? "insufficient_data" : "ok",
    customersWithActivity,
    recurringCustomers,
    recurrenceRate: customersWithActivity === 0 ? null : round2(recurringCustomers / customersWithActivity),
    newCustomers,
  };
}

// --- Metric 4a implementation -------------------------------------------------

export type ChurnLevel = "yellow" | "red";

export interface CustomerChurnAlert {
  userId: string;
  name: string;
  daysInactive: number;
  level: ChurnLevel;
}

export interface CustomerChurn {
  windowDays: number;
  yellowThresholdDays: number;
  redThresholdDays: number;
  yellowCount: number;
  redCount: number;
  alerts: CustomerChurnAlert[];
}

/** Metric 4a (`16d` §4.1): days since a customer's last `COMPLETED` booking
 * (or since `User.createdAt` if they never had one), against thresholds
 * derived from the SAME recurrence window (never a second independent
 * number). A brand-new customer with no bookings yet simply has few days
 * inactive — never an alert, never "insufficient data" (that state is
 * tenant-wide, see {@link computeTenantActivityChurn}, not per-customer).
 * A customer with an upcoming `PENDING`/`CONFIRMED` booking is skipped
 * (Hito 20c), matching the CRM's "En riesgo"/"Perdido" segments. */
export function computeCustomerChurnAlerts(
  bookings: FinanceBookingRecord[],
  customers: FinanceCustomerRecord[],
  now: Date,
  windowDays: number = DEFAULT_RECURRENCE_WINDOW_DAYS,
): CustomerChurn {
  const yellowThresholdDays = windowDays * CHURN_YELLOW_WINDOW_MULTIPLIER;
  const redThresholdDays = windowDays * CHURN_RED_WINDOW_MULTIPLIER;

  // Same rule as the CRM segments (`crm.rules.ts`): a customer with an
  // upcoming `PENDING`/`CONFIRMED` booking is coming back, so never an alert.
  const usersWithUpcoming = new Set<string>();
  for (const b of bookings) {
    if ((b.status === "PENDING" || b.status === "CONFIRMED") && b.startTime >= now) {
      usersWithUpcoming.add(b.userId);
    }
  }

  const lastCompletedByUser = new Map<string, Date>();
  for (const b of bookings) {
    if (b.status !== "COMPLETED") continue;
    const existing = lastCompletedByUser.get(b.userId);
    if (!existing || b.startTime > existing) lastCompletedByUser.set(b.userId, b.startTime);
  }

  const all: CustomerChurnAlert[] = [];
  let yellowCount = 0;
  let redCount = 0;

  for (const customer of customers) {
    if (usersWithUpcoming.has(customer.id)) continue;
    const anchor = lastCompletedByUser.get(customer.id) ?? customer.createdAt;
    const daysInactive = Math.floor((now.getTime() - anchor.getTime()) / MS_PER_DAY);
    if (daysInactive >= redThresholdDays) {
      redCount += 1;
      all.push({ userId: customer.id, name: customer.name, daysInactive, level: "red" });
    } else if (daysInactive >= yellowThresholdDays) {
      yellowCount += 1;
      all.push({ userId: customer.id, name: customer.name, daysInactive, level: "yellow" });
    }
  }

  all.sort((a, b) => b.daysInactive - a.daysInactive);

  return {
    windowDays,
    yellowThresholdDays,
    redThresholdDays,
    yellowCount,
    redCount,
    alerts: all.slice(0, CUSTOMER_CHURN_ALERTS_MAX_RESULTS),
  };
}

// --- Metric 4b implementation -------------------------------------------------

export interface ActivityVariation {
  periodDays: number;
  currentPeriodCompleted: number;
  previousPeriodCompleted: number;
  status: "insufficient_data" | "ok";
  variationPct: number | null;
  alertLevel: "none" | "alert" | null;
}

function computeActivityVariation(
  bookings: FinanceBookingRecord[],
  now: Date,
  periodDays: number,
  alertThresholdPct: number,
): ActivityVariation {
  const currentFrom = new Date(now.getTime() - periodDays * MS_PER_DAY);
  const previousFrom = new Date(now.getTime() - 2 * periodDays * MS_PER_DAY);

  const currentPeriodCompleted = bookings.filter(
    (b) => b.status === "COMPLETED" && b.startTime >= currentFrom && b.startTime < now,
  ).length;
  const previousPeriodCompleted = bookings.filter(
    (b) => b.status === "COMPLETED" && b.startTime >= previousFrom && b.startTime < currentFrom,
  ).length;

  if (previousPeriodCompleted < TENANT_ACTIVITY_MIN_PREVIOUS_COMPLETED) {
    return {
      periodDays,
      currentPeriodCompleted,
      previousPeriodCompleted,
      status: "insufficient_data",
      variationPct: null,
      alertLevel: null,
    };
  }

  const variationPct = round2(
    ((currentPeriodCompleted - previousPeriodCompleted) / previousPeriodCompleted) * 100,
  );
  return {
    periodDays,
    currentPeriodCompleted,
    previousPeriodCompleted,
    status: "ok",
    variationPct,
    alertLevel: variationPct <= alertThresholdPct ? "alert" : "none",
  };
}

export interface TenantActivityChurn {
  week: ActivityVariation;
  month: ActivityVariation;
}

/** Metric 4b (`16d` §4.2): period-over-period variation of `COMPLETED`
 * bookings, week-over-week AND month-over-month (both cadences the spec
 * asks for). `status: "insufficient_data"` (never a raw `%`) when the
 * PREVIOUS period has fewer than {@link TENANT_ACTIVITY_MIN_PREVIOUS_COMPLETED}
 * `COMPLETED` bookings — the spec's own "Tenant nuevo" special case, closing
 * the division-by-zero / "0->1 reads as +∞%" trap it explicitly calls out. */
export function computeTenantActivityChurn(bookings: FinanceBookingRecord[], now: Date): TenantActivityChurn {
  return {
    week: computeActivityVariation(bookings, now, TENANT_ACTIVITY_WEEK_PERIOD_DAYS, TENANT_ACTIVITY_WEEK_ALERT_PCT),
    month: computeActivityVariation(
      bookings,
      now,
      TENANT_ACTIVITY_MONTH_PERIOD_DAYS,
      TENANT_ACTIVITY_MONTH_ALERT_PCT,
    ),
  };
}
