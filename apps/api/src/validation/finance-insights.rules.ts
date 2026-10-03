import type { BookingStatus } from "@prisma/client";
import { WEEKDAYS, getLocalParts, readWindow, type LocalParts, type Weekday } from "./business-hours.rules";
import type { FinanceBookingRecord, PeriodAmount } from "./finance-analytics.rules";

/**
 * Pure calculation layer for the Hito 20b additions to the "Finanzas" panel
 * (`docs/hitos/20b_finanzas_mercado_propuesta.md`, Parte A: F1, F2, F3, F6,
 * F7 and F10). Same "pure rule + test" contract as
 * `finance-analytics.rules.ts`: tenant-scoped plain data in, a `now: Date`
 * the caller controls, no Prisma, no HTTP.
 *
 * Unlike the Hito 17b metrics (trailing UTC windows), everything here is
 * bucketed by the TENANT'S LOCAL calendar (`Tenant.timezone`), reusing the
 * same `Intl`-based wall-clock reader as `business-hours.rules.ts`. A heat
 * map by hour or a "this month" forecast is wrong by a whole bucket if it is
 * read in UTC, which a trailing "last 30 days" window is not.
 *
 * Every monetary figure uses the booking's `price`, which today is the
 * service's CURRENT price (see `FinanceBookingRecord`). F8 of the proposal
 * (`Booking.priceAtBooking`, pending gate 4.1) is what makes the historical
 * series below exact.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_MINUTE = 60 * 1000;
const MINUTES_PER_HOUR = 60;
const NOON_MINUTE_OF_DAY = 12 * MINUTES_PER_HOUR;
const FALLBACK_TIME_ZONE = "UTC";

/** F1: the occupancy window is the last N FULL local days (today excluded,
 * it is still being sold). Four weeks so every weekday appears 4 times. */
export const OCCUPANCY_WINDOW_DAYS = 28;
/** F2: demand heat map window. Long enough for a weekday × hour grid of a
 * small business to have more than a handful of bookings per cell. */
export const DEMAND_HEATMAP_WINDOW_DAYS = 90;
/** Heat-map hour span used when the tenant has no opening hours and no
 * bookings in the window, so the grid is never empty-shaped. */
export const DEMAND_HEATMAP_DEFAULT_FROM_HOUR = 8;
export const DEMAND_HEATMAP_DEFAULT_TO_HOUR = 20;
/** F3: points in each revenue series. */
export const REVENUE_TREND_MONTHS = 12;
export const REVENUE_TREND_WEEKS = 12;
/** F6: how many previous full months feed the "pickup" estimate, and how
 * many of them must have activity before the estimate is shown at all. */
export const FORECAST_PICKUP_HISTORY_MONTHS = 3;
export const FORECAST_MIN_PICKUP_MONTHS = 2;
/** F7: tolerance (as a fraction of the goal) around the elapsed share of
 * the month inside which the pace reads "on track". */
export const GOAL_PACE_TOLERANCE = 0.05;
/** F10: longest export range accepted, in local days (inclusive). */
export const EXPORT_MAX_RANGE_DAYS = 366;

/** Statuses that block a resource's time. `PENDING` is a request not yet
 * accepted and `CANCELLED` freed the slot. */
/** A no-show still blocked the slot (Hito 20f), so it counts as occupied. */
const OCCUPYING_STATUSES: ReadonlySet<BookingStatus> = new Set<BookingStatus>(["CONFIRMED", "COMPLETED", "NO_SHOW"]);

// --- Shared input shapes -----------------------------------------------------

export interface FinanceResourceRecord {
  id: string;
  name: string;
}

/** The two `Tenant` fields every local-calendar metric needs. Both come
 * from free-form columns (`businessHours` is `Json`, `timezone` is free
 * text), so both are treated as untrusted. */
export interface TenantCalendar {
  timeZone: string;
  businessHours: unknown;
}

// --- Local calendar helpers ---------------------------------------------------

/** Returns `timeZone` if `Intl` accepts it, `"UTC"` otherwise. Analytics
 * never fail because of a mistyped zone; they degrade to UTC buckets. */
export function resolveTimeZone(timeZone: string): string {
  try {
    getLocalParts(new Date(0), timeZone);
    return timeZone;
  } catch (error) {
    if (error instanceof RangeError) {
      return FALLBACK_TIME_ZONE;
    }
    throw error;
  }
}

function yearOf(dateKey: number): number {
  return Math.floor(dateKey / 10_000);
}

function monthOf(dateKey: number): number {
  return Math.floor(dateKey / 100) % 100;
}

function dayOf(dateKey: number): number {
  return dateKey % 100;
}

/** `yyyymm` of a `yyyymmdd` date key. */
function monthKeyOf(dateKey: number): number {
  return Math.floor(dateKey / 100);
}

/** `yyyymm` shifted by `delta` months. */
function addMonths(monthKey: number, delta: number): number {
  const index = Math.floor(monthKey / 100) * 12 + (monthKey % 100) - 1 + delta;
  return Math.floor(index / 12) * 100 + (index % 12) + 1;
}

function daysInMonth(monthKey: number): number {
  return new Date(Date.UTC(Math.floor(monthKey / 100), monthKey % 100, 0)).getUTCDate();
}

function formatMonthKey(monthKey: number): string {
  return `${Math.floor(monthKey / 100)}-${String(monthKey % 100).padStart(2, "0")}`;
}

function formatDateKey(dateKey: number): string {
  return `${yearOf(dateKey)}-${String(monthOf(dateKey)).padStart(2, "0")}-${String(dayOf(dateKey)).padStart(2, "0")}`;
}

/** Calendar arithmetic on a local date key (no zone involved: a date is a date). */
function addDays(dateKey: number, delta: number): number {
  const d = new Date(Date.UTC(yearOf(dateKey), monthOf(dateKey) - 1, dayOf(dateKey)) + delta * MS_PER_DAY);
  return d.getUTCFullYear() * 10_000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
}

/** Local date key of the Monday that starts the week of `parts`. */
function weekStartKey(parts: LocalParts): number {
  return addDays(parts.dateKey, -WEEKDAYS.indexOf(parts.weekday));
}

/**
 * The last `count` full local days before today, newest first, with their
 * weekday. Steps back from today's local NOON rather than from `now`, so a
 * DST change (23 h or 25 h day) can never skip or repeat a date.
 * Exported for the per-resource sheet (`resource-insights.rules.ts`), which
 * must use the exact same window as F1.
 */
export function previousLocalDays(now: Date, timeZone: string, count: number): Map<number, Weekday> {
  const today = getLocalParts(now, timeZone);
  const noonToday = now.getTime() + (NOON_MINUTE_OF_DAY - today.minuteOfDay) * MS_PER_MINUTE;
  const days = new Map<number, Weekday>();
  for (let offset = 1; offset <= count; offset += 1) {
    const parts = getLocalParts(new Date(noonToday - offset * MS_PER_DAY), timeZone);
    days.set(parts.dateKey, parts.weekday);
  }
  return days;
}

function windowMinutes(businessHours: unknown, weekday: Weekday): number {
  const window = readWindow(businessHours, weekday);
  return window ? window.closeMin - window.openMin : 0;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator > 0 ? round4(numerator / denominator) : null;
}

function bookingMinutes(booking: FinanceBookingRecord): number {
  return Math.max(0, (booking.endTime.getTime() - booking.startTime.getTime()) / MS_PER_MINUTE);
}

// --- F1: occupancy and income per available hour -------------------------------

export interface OccupancyByWeekday {
  weekday: Weekday;
  availableHours: number;
  bookedHours: number;
  occupancyRate: number | null;
}

export interface OccupancyByResource {
  resourceId: string;
  resourceName: string;
  bookedHours: number;
  occupancyRate: number | null;
  incomeGenerated: number;
}

export interface Occupancy {
  windowDays: number;
  /** `no_business_hours`: no usable opening window on any weekday, so there
   * is no "available time" to divide by. `no_resources`: no active
   * `Resource`. Both return zeros and `null` rates, never a fake 0 %. */
  status: "ok" | "no_business_hours" | "no_resources";
  availableHours: number;
  bookedHours: number;
  occupancyRate: number | null;
  /** `COMPLETED` income in the window. "Ingreso", never margin (no costs in the schema). */
  incomeGenerated: number;
  incomePerAvailableHour: number | null;
  byWeekday: OccupancyByWeekday[];
  byResource: OccupancyByResource[];
}

/**
 * F1: share of the opening hours that were sold, over the last
 * {@link OCCUPANCY_WINDOW_DAYS} full local days.
 *
 * - Available time = opening window of each day × number of ACTIVE
 *   resources (each resource is assumed bookable for the whole window; the
 *   schema has no per-resource schedule).
 * - Booked time = duration of `CONFIRMED`/`COMPLETED` bookings of active
 *   resources whose local start date is in the window. A past `CONFIRMED`
 *   booking the business never marked `COMPLETED` still used the slot.
 * - Income per available hour = `COMPLETED` income ÷ available hours.
 *
 * @param bookings - Every booking of the tenant.
 * @param activeResources - The tenant's active resources.
 * @param calendar - Tenant timezone and raw `businessHours`.
 * @param now - Reference instant.
 * @param windowDays - Full local days to look back.
 * @returns The occupancy summary, by weekday (Monday first) and by resource.
 */
export function computeOccupancy(
  bookings: FinanceBookingRecord[],
  activeResources: FinanceResourceRecord[],
  calendar: TenantCalendar,
  now: Date,
  windowDays: number = OCCUPANCY_WINDOW_DAYS,
): Occupancy {
  const timeZone = resolveTimeZone(calendar.timeZone);
  const days = previousLocalDays(now, timeZone, windowDays);
  const hasAnyWindow = WEEKDAYS.some((weekday) => windowMinutes(calendar.businessHours, weekday) > 0);
  const resourceCount = activeResources.length;

  const occurrences = new Map<Weekday, number>(WEEKDAYS.map((weekday) => [weekday, 0]));
  for (const weekday of days.values()) {
    occurrences.set(weekday, (occurrences.get(weekday) ?? 0) + 1);
  }

  const availableMinutesByWeekday = new Map<Weekday, number>(
    WEEKDAYS.map((weekday) => [
      weekday,
      windowMinutes(calendar.businessHours, weekday) * (occurrences.get(weekday) ?? 0) * resourceCount,
    ]),
  );
  const availableMinutesPerResource = WEEKDAYS.reduce(
    (sum, weekday) => sum + windowMinutes(calendar.businessHours, weekday) * (occurrences.get(weekday) ?? 0),
    0,
  );

  const activeIds = new Set(activeResources.map((resource) => resource.id));
  const bookedMinutesByWeekday = new Map<Weekday, number>(WEEKDAYS.map((weekday) => [weekday, 0]));
  const bookedMinutesByResource = new Map<string, number>();
  const incomeByResource = new Map<string, number>();
  let incomeGenerated = 0;

  for (const booking of bookings) {
    const parts = getLocalParts(booking.startTime, timeZone);
    if (!days.has(parts.dateKey)) continue;

    if (booking.status === "COMPLETED") {
      incomeGenerated += booking.price;
      if (activeIds.has(booking.resourceId)) {
        incomeByResource.set(booking.resourceId, (incomeByResource.get(booking.resourceId) ?? 0) + booking.price);
      }
    }
    if (!OCCUPYING_STATUSES.has(booking.status) || !activeIds.has(booking.resourceId)) continue;

    const minutes = bookingMinutes(booking);
    bookedMinutesByWeekday.set(parts.weekday, (bookedMinutesByWeekday.get(parts.weekday) ?? 0) + minutes);
    bookedMinutesByResource.set(booking.resourceId, (bookedMinutesByResource.get(booking.resourceId) ?? 0) + minutes);
  }

  const status: Occupancy["status"] = !hasAnyWindow ? "no_business_hours" : resourceCount === 0 ? "no_resources" : "ok";
  const totalAvailable = status === "ok" ? availableMinutesPerResource * resourceCount : 0;
  const totalBooked = [...bookedMinutesByWeekday.values()].reduce((sum, minutes) => sum + minutes, 0);
  const availableHours = round1(totalAvailable / MINUTES_PER_HOUR);

  return {
    windowDays,
    status,
    availableHours,
    bookedHours: round1(totalBooked / MINUTES_PER_HOUR),
    occupancyRate: status === "ok" ? ratio(totalBooked, totalAvailable) : null,
    incomeGenerated: round2(incomeGenerated),
    incomePerAvailableHour: status === "ok" && availableHours > 0 ? round2(incomeGenerated / (totalAvailable / MINUTES_PER_HOUR)) : null,
    byWeekday: WEEKDAYS.map((weekday) => {
      const available = status === "ok" ? (availableMinutesByWeekday.get(weekday) ?? 0) : 0;
      const booked = bookedMinutesByWeekday.get(weekday) ?? 0;
      return {
        weekday,
        availableHours: round1(available / MINUTES_PER_HOUR),
        bookedHours: round1(booked / MINUTES_PER_HOUR),
        occupancyRate: ratio(booked, available),
      };
    }),
    byResource: activeResources
      .map((resource) => {
        const booked = bookedMinutesByResource.get(resource.id) ?? 0;
        return {
          resourceId: resource.id,
          resourceName: resource.name,
          bookedHours: round1(booked / MINUTES_PER_HOUR),
          occupancyRate: status === "ok" ? ratio(booked, availableMinutesPerResource) : null,
          incomeGenerated: round2(incomeByResource.get(resource.id) ?? 0),
        };
      })
      .sort((a, b) => b.bookedHours - a.bookedHours),
  };
}

// --- F2: demand heat map ------------------------------------------------------------

export interface DemandHeatmapRow {
  weekday: Weekday;
  /** One count per hour, `counts[i]` is hour `fromHour + i` (local). */
  counts: number[];
}

export interface DemandHeatmap {
  windowDays: number;
  fromHour: number;
  /** Exclusive. */
  toHour: number;
  totalBookings: number;
  maxCount: number;
  rows: DemandHeatmapRow[];
}

/**
 * F2: requested bookings by local weekday × start hour over the last
 * {@link DEMAND_HEATMAP_WINDOW_DAYS} days. Counts every status except
 * `CANCELLED` (a `PENDING` request is demand even if it was never
 * accepted). The hour span covers the opening hours and widens to include
 * any booking made outside them, so no booking is silently dropped.
 *
 * @returns Seven rows, Monday first, each with one count per hour.
 */
export function computeDemandHeatmap(
  bookings: FinanceBookingRecord[],
  calendar: TenantCalendar,
  now: Date,
  windowDays: number = DEMAND_HEATMAP_WINDOW_DAYS,
): DemandHeatmap {
  const timeZone = resolveTimeZone(calendar.timeZone);
  const from = new Date(now.getTime() - windowDays * MS_PER_DAY);

  const samples: { weekday: Weekday; hour: number }[] = [];
  for (const booking of bookings) {
    if (booking.status === "CANCELLED" || booking.startTime < from || booking.startTime >= now) continue;
    const parts = getLocalParts(booking.startTime, timeZone);
    samples.push({ weekday: parts.weekday, hour: Math.floor(parts.minuteOfDay / MINUTES_PER_HOUR) });
  }

  let fromHour = Number.POSITIVE_INFINITY;
  let toHour = Number.NEGATIVE_INFINITY;
  for (const weekday of WEEKDAYS) {
    const window = readWindow(calendar.businessHours, weekday);
    if (!window) continue;
    fromHour = Math.min(fromHour, Math.floor(window.openMin / MINUTES_PER_HOUR));
    toHour = Math.max(toHour, Math.ceil(window.closeMin / MINUTES_PER_HOUR));
  }
  for (const sample of samples) {
    fromHour = Math.min(fromHour, sample.hour);
    toHour = Math.max(toHour, sample.hour + 1);
  }
  if (!Number.isFinite(fromHour) || !Number.isFinite(toHour)) {
    fromHour = DEMAND_HEATMAP_DEFAULT_FROM_HOUR;
    toHour = DEMAND_HEATMAP_DEFAULT_TO_HOUR;
  }

  const rows: DemandHeatmapRow[] = WEEKDAYS.map((weekday) => ({
    weekday,
    counts: Array.from({ length: toHour - fromHour }, () => 0),
  }));
  for (const sample of samples) {
    const row = rows[WEEKDAYS.indexOf(sample.weekday)]!;
    const index = sample.hour - fromHour;
    row.counts[index] = (row.counts[index] ?? 0) + 1;
  }

  return {
    windowDays,
    fromHour,
    toHour,
    totalBookings: samples.length,
    maxCount: Math.max(0, ...rows.flatMap((row) => row.counts)),
    rows,
  };
}

// --- F3: revenue trend ----------------------------------------------------------------

export interface RevenueMonthPoint {
  /** `YYYY-MM`, local calendar. */
  month: string;
  amount: number;
  bookingCount: number;
  /** Same month one year earlier. `null` when the tenant has no `COMPLETED`
   * booking that old, so "no history" never reads as "0 € last year". */
  previousYearAmount: number | null;
  isCurrent: boolean;
}

export interface RevenueWeekPoint {
  /** `YYYY-MM-DD` of the local Monday that starts the week. */
  weekStart: string;
  amount: number;
  bookingCount: number;
  isCurrent: boolean;
}

export interface RevenueTrend {
  months: RevenueMonthPoint[];
  weeks: RevenueWeekPoint[];
}

/**
 * F3: `COMPLETED` income per local month (last {@link REVENUE_TREND_MONTHS},
 * current month included and flagged as partial) and per local week
 * (last {@link REVENUE_TREND_WEEKS}), oldest first.
 */
export function computeRevenueTrend(
  bookings: readonly Pick<FinanceBookingRecord, "status" | "startTime" | "price">[],
  calendar: TenantCalendar,
  now: Date,
): RevenueTrend {
  const timeZone = resolveTimeZone(calendar.timeZone);
  const today = getLocalParts(now, timeZone);
  const currentMonth = monthKeyOf(today.dateKey);
  const currentWeek = weekStartKey(today);

  const byMonth = new Map<number, PeriodAmount>();
  const byWeek = new Map<number, PeriodAmount>();
  let earliestMonth = Number.POSITIVE_INFINITY;

  for (const booking of bookings) {
    if (booking.status !== "COMPLETED" || booking.startTime >= now) continue;
    const parts = getLocalParts(booking.startTime, timeZone);
    const month = monthKeyOf(parts.dateKey);
    const week = weekStartKey(parts);
    earliestMonth = Math.min(earliestMonth, month);
    for (const [map, key] of [
      [byMonth, month],
      [byWeek, week],
    ] as const) {
      const entry = map.get(key) ?? { amount: 0, bookingCount: 0 };
      entry.amount += booking.price;
      entry.bookingCount += 1;
      map.set(key, entry);
    }
  }

  const months: RevenueMonthPoint[] = [];
  for (let offset = REVENUE_TREND_MONTHS - 1; offset >= 0; offset -= 1) {
    const month = addMonths(currentMonth, -offset);
    const previousYear = addMonths(month, -12);
    const entry = byMonth.get(month);
    months.push({
      month: formatMonthKey(month),
      amount: round2(entry?.amount ?? 0),
      bookingCount: entry?.bookingCount ?? 0,
      previousYearAmount: previousYear >= earliestMonth ? round2(byMonth.get(previousYear)?.amount ?? 0) : null,
      isCurrent: month === currentMonth,
    });
  }

  const weeks: RevenueWeekPoint[] = [];
  for (let offset = REVENUE_TREND_WEEKS - 1; offset >= 0; offset -= 1) {
    const week = addDays(currentWeek, -7 * offset);
    const entry = byWeek.get(week);
    weeks.push({
      weekStart: formatDateKey(week),
      amount: round2(entry?.amount ?? 0),
      bookingCount: entry?.bookingCount ?? 0,
      isCurrent: week === currentWeek,
    });
  }

  return { months, weeks };
}

// --- F6 + F7: month forecast and goal pace ----------------------------------------------

export type GoalPace = "ahead" | "on_track" | "behind";

export interface MonthForecast {
  /** `YYYY-MM`, local calendar. */
  month: string;
  daysInMonth: number;
  dayOfMonth: number;
  /** Share of the month already elapsed, `0..1`. */
  elapsedFraction: number;
  /** `COMPLETED` bookings of this month that already happened. */
  realized: PeriodAmount;
  /** `CONFIRMED` bookings still to come this month. */
  onBooks: PeriodAmount;
  /** Income that, in previous months, was booked from this day of the month
   * onwards for the rest of that month (bookings that did not exist yet at
   * this point). Averaged over the last {@link FORECAST_PICKUP_HISTORY_MONTHS}
   * months that had activity. */
  pickup: {
    status: "ok" | "insufficient_data";
    monthsUsed: number;
    amount: number | null;
  };
  /** realized + onBooks + pickup (pickup counts as 0 when insufficient). */
  forecast: number;
  goal: {
    monthlyRevenueGoal: number | null;
    /** realized ÷ goal. */
    progressRate: number | null;
    /** forecast ÷ goal. */
    forecastRate: number | null;
    pace: GoalPace | null;
  };
}

/**
 * F6 + F7: what this local month will likely close at, and how it tracks
 * against the tenant's monthly goal.
 *
 * Pickup method: for each of the previous {@link FORECAST_PICKUP_HISTORY_MONTHS}
 * months, sum the `COMPLETED` income whose local start date AND creation
 * date are both on or after the same day-of-month as today (clamped to that
 * month's length). That is "money that was still to be booked at this point
 * of the month". Months with no `COMPLETED` booking at all are skipped;
 * fewer than {@link FORECAST_MIN_PICKUP_MONTHS} usable months means
 * `insufficient_data` and the forecast is only what is already known.
 *
 * Pace compares `realized` against the elapsed share of the month. It only
 * counts `COMPLETED` bookings, so a business that does not mark bookings as
 * completed reads as "behind" (same inherited risk as `16d` §6).
 *
 * @param monthlyRevenueGoal - Positive goal, or `null` when not set.
 */
export function computeMonthForecast(
  bookings: FinanceBookingRecord[],
  calendar: TenantCalendar,
  now: Date,
  monthlyRevenueGoal: number | null,
): MonthForecast {
  const timeZone = resolveTimeZone(calendar.timeZone);
  const today = getLocalParts(now, timeZone);
  const currentMonth = monthKeyOf(today.dateKey);
  const dayOfMonth = dayOf(today.dateKey);
  const monthLength = daysInMonth(currentMonth);
  const elapsedFraction = round4((dayOfMonth - 1 + today.minuteOfDay / (24 * MINUTES_PER_HOUR)) / monthLength);

  const realized: PeriodAmount = { amount: 0, bookingCount: 0 };
  const onBooks: PeriodAmount = { amount: 0, bookingCount: 0 };
  const historyMonths = new Map<number, { hadActivity: boolean; pickup: number }>();
  for (let offset = 1; offset <= FORECAST_PICKUP_HISTORY_MONTHS; offset += 1) {
    historyMonths.set(addMonths(currentMonth, -offset), { hadActivity: false, pickup: 0 });
  }

  for (const booking of bookings) {
    const start = getLocalParts(booking.startTime, timeZone);
    const month = monthKeyOf(start.dateKey);

    if (month === currentMonth) {
      if (booking.status === "COMPLETED" && booking.startTime < now) {
        realized.amount += booking.price;
        realized.bookingCount += 1;
      } else if (booking.status === "CONFIRMED" && booking.startTime >= now) {
        onBooks.amount += booking.price;
        onBooks.bookingCount += 1;
      }
      continue;
    }

    const history = historyMonths.get(month);
    if (!history || booking.status !== "COMPLETED") continue;
    history.hadActivity = true;
    const threshold = month * 100 + Math.min(dayOfMonth, daysInMonth(month));
    const created = getLocalParts(booking.createdAt, timeZone);
    if (start.dateKey >= threshold && created.dateKey >= threshold) {
      history.pickup += booking.price;
    }
  }

  const usable = [...historyMonths.values()].filter((history) => history.hadActivity);
  const pickupStatus = usable.length >= FORECAST_MIN_PICKUP_MONTHS ? "ok" : "insufficient_data";
  const pickupAmount =
    pickupStatus === "ok" ? round2(usable.reduce((sum, history) => sum + history.pickup, 0) / usable.length) : null;

  const realizedAmount = round2(realized.amount);
  const forecast = round2(realizedAmount + onBooks.amount + (pickupAmount ?? 0));
  const goal = monthlyRevenueGoal !== null && monthlyRevenueGoal > 0 ? monthlyRevenueGoal : null;
  const progressRate = goal !== null ? round4(realizedAmount / goal) : null;

  let pace: GoalPace | null = null;
  if (progressRate !== null) {
    if (progressRate >= elapsedFraction + GOAL_PACE_TOLERANCE) pace = "ahead";
    else if (progressRate < elapsedFraction - GOAL_PACE_TOLERANCE) pace = "behind";
    else pace = "on_track";
  }

  return {
    month: formatMonthKey(currentMonth),
    daysInMonth: monthLength,
    dayOfMonth,
    elapsedFraction,
    realized: { amount: realizedAmount, bookingCount: realized.bookingCount },
    onBooks: { amount: round2(onBooks.amount), bookingCount: onBooks.bookingCount },
    pickup: { status: pickupStatus, monthsUsed: usable.length, amount: pickupAmount },
    forecast,
    goal: {
      monthlyRevenueGoal: goal,
      progressRate,
      forecastRate: goal !== null ? round4(forecast / goal) : null,
      pace,
    },
  };
}

/** Key under `Tenant.configJson` where F7's goal lives (same "no migration,
 * a key in `configJson`" approach as `mood`, Hito 17a). */
export const MONTHLY_REVENUE_GOAL_CONFIG_KEY = "monthlyRevenueGoal";

/** Reads the monthly goal out of the untrusted `Tenant.configJson`.
 * Anything that is not a positive finite number reads as "not set". */
export function readMonthlyRevenueGoal(configJson: unknown): number | null {
  if (typeof configJson !== "object" || configJson === null || Array.isArray(configJson)) {
    return null;
  }
  const value = (configJson as Record<string, unknown>)[MONTHLY_REVENUE_GOAL_CONFIG_KEY];
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

// --- F10: CSV export for the accountant ----------------------------------------------

export interface FinanceExportRow {
  startTime: Date;
  serviceName: string;
  resourceName: string;
  status: BookingStatus;
  price: number;
}

/** A product sale for the same CSV (Hito 23a). `amount` = quantity × unit price. */
export interface ProductSaleExportRow {
  soldAt: Date;
  productName: string;
  quantity: number;
  amount: number;
  voided: boolean;
}

/** Inclusive local date range, as `yyyymmdd` keys. */
export interface LocalDateRange {
  fromKey: number;
  toKey: number;
}

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parses a `YYYY-MM-DD` string into a `yyyymmdd` key, or `null` if it is
 * not a real calendar date (`2026-02-30` is rejected). */
export function parseIsoDateKey(value: string): number | null {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return year * 10_000 + month * 100 + day;
}

/** Number of local days in an inclusive range. */
export function rangeLengthDays(range: LocalDateRange): number {
  const toUtc = (key: number) => Date.UTC(yearOf(key), monthOf(key) - 1, dayOf(key));
  return Math.round((toUtc(range.toKey) - toUtc(range.fromKey)) / MS_PER_DAY) + 1;
}

const EXPORT_STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING: "Pendiente",
  CONFIRMED: "Confirmada",
  CANCELLED: "Cancelada",
  COMPLETED: "Completada",
  NO_SHOW: "No presentado",
};

const CSV_SEPARATOR = ";";
/** Excel needs the BOM to open a UTF-8 CSV with accents intact. */
const CSV_BOM = "﻿";
/** A cell starting with one of these is run as a formula by spreadsheet
 * apps (CSV injection). Prefixing a quote makes it literal text. */
const FORMULA_TRIGGERS = /^[=+\-@\t\r]/;

function csvCell(value: string): string {
  const safe = FORMULA_TRIGGERS.test(value) ? `'${value}` : value;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** `12.5` -> `"12,50"`: decimal comma, what a Spanish spreadsheet expects
 * with a `;` separator. */
function csvAmount(amount: number): string {
  return amount.toFixed(2).replace(".", ",");
}

/**
 * F10: bookings and, since Hito 23a, product sales in an inclusive local
 * date range as a `;`-separated CSV (Spanish spreadsheet convention), sorted
 * by time. "Tipo" tells a booking ("Reserva") from a sale ("Producto").
 * Deliberately has NO customer column: the accountant needs amounts and
 * dates, not personal data (root `CLAUDE.md` §4, PII).
 *
 * @returns The CSV text, BOM included, `\r\n` line endings.
 */
export function buildBookingsCsv(
  rows: FinanceExportRow[],
  range: LocalDateRange,
  timeZone: string,
  currencyCode: string,
  productRows: readonly ProductSaleExportRow[] = [],
): string {
  const zone = resolveTimeZone(timeZone);
  const lines = [["Fecha", "Hora", "Tipo", "Concepto", "Recurso", "Estado", "Cantidad", "Importe", "Moneda"].join(CSV_SEPARATOR)];

  const entries = [
    ...rows.map((row) => ({
      at: row.startTime,
      cells: ["Reserva", csvCell(row.serviceName), csvCell(row.resourceName), EXPORT_STATUS_LABELS[row.status], "1", csvAmount(row.price)],
    })),
    ...productRows.map((row) => ({
      at: row.soldAt,
      cells: ["Producto", csvCell(row.productName), "", row.voided ? "Anulada" : "Vendido", String(row.quantity), csvAmount(row.amount)],
    })),
  ];
  const inRange = entries
    .map((entry) => ({ entry, parts: getLocalParts(entry.at, zone) }))
    .filter(({ parts }) => parts.dateKey >= range.fromKey && parts.dateKey <= range.toKey)
    .sort((a, b) => a.entry.at.getTime() - b.entry.at.getTime());

  for (const { entry, parts } of inRange) {
    const hour = String(Math.floor(parts.minuteOfDay / MINUTES_PER_HOUR)).padStart(2, "0");
    const minute = String(parts.minuteOfDay % MINUTES_PER_HOUR).padStart(2, "0");
    lines.push([formatDateKey(parts.dateKey), `${hour}:${minute}`, ...entry.cells, csvCell(currencyCode)].join(CSV_SEPARATOR));
  }

  return `${CSV_BOM}${lines.join("\r\n")}\r\n`;
}
