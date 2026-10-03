import type { BookingStatus } from "@prisma/client";
import { getLocalParts } from "./business-hours.rules";
import { ACTIVE_BOOKING_STATUSES } from "./booking.rules";
import { DEFAULT_RECURRENCE_WINDOW_DAYS, type FinanceBookingRecord } from "./finance-analytics.rules";
import {
  OCCUPANCY_WINDOW_DAYS,
  computeRevenueTrend,
  previousLocalDays,
  resolveTimeZone,
  type RevenueTrend,
  type TenantCalendar,
} from "./finance-insights.rules";
import { computeResourceTopCustomers, type ResourceTopCustomer } from "./resource-insights.rules";

/**
 * Pure calculation layer for the per-service sheet (`/services/[id]`,
 * Hito 23a, `docs/hitos/23a_servicios_productos_propuesta.md`). Same
 * "pure rule + test" contract as the resource sheet: tenant-scoped plain
 * data in, a `now: Date` the caller controls, no Prisma, no HTTP.
 *
 * Periods match the resource sheet (last 28 full local days against the 28
 * before) so both sheets compare the same windows. Income is always
 * `COMPLETED` income ("ingreso", never margin), price as in Finanzas
 * (`priceAtBooking ?? service.price`).
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Days ahead covered by "Próximas reservas". */
export const SERVICE_AGENDA_DAYS = 14;
/** "Quién lo presta" looks back this far (same as the resource's services mix). */
export const SERVICE_RESOURCE_MIX_WINDOW_DAYS = DEFAULT_RECURRENCE_WINDOW_DAYS;
/** Rows of history sent to the sheet; the page paginates them locally. */
export const SERVICE_HISTORY_LIMIT = 200;

/** Statuses that used a slot (same set as F1 occupancy). */
const OCCUPYING_STATUSES: ReadonlySet<BookingStatus> = new Set<BookingStatus>(["CONFIRMED", "COMPLETED", "NO_SHOW"]);
const SLOT_HOLDING_STATUSES: ReadonlySet<BookingStatus> = new Set<BookingStatus>(ACTIVE_BOOKING_STATUSES);

/** A booking of the tenant with the names the service sheet displays. */
export interface ServiceBookingRecord extends FinanceBookingRecord {
  serviceName: string;
  resourceName: string;
  /** `User.name` (the CRM record the sheet links to). */
  userName: string;
  /** Name typed for this booking (`Booking.contactName`), if any. */
  contactName: string | null;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator > 0 ? Math.round((numerator / denominator) * 10_000) / 10_000 : null;
}

// --- KPIs ------------------------------------------------------------------------

export interface ServicePeriodKpis {
  /** `COMPLETED` income of this service. */
  income: number;
  completedCount: number;
  averageTicket: number | null;
  /** Share of the tenant's `COMPLETED` income that came from this service. */
  incomeShare: number | null;
  /** `NO_SHOW / (COMPLETED + NO_SHOW)`. */
  noShowRate: number | null;
  /** `CANCELLED` over every booking of the service in the period. */
  cancellationRate: number | null;
  /** Distinct customers with an occupying booking in the period. */
  uniqueCustomers: number;
  /** Share of those customers with a `COMPLETED` visit of this service before the period. */
  returningCustomerRate: number | null;
}

export interface ServiceKpis {
  windowDays: number;
  current: ServicePeriodKpis;
  previous: ServicePeriodKpis;
}

function periodKpis(
  bookings: readonly ServiceBookingRecord[],
  serviceId: string,
  timeZone: string,
  reference: Date,
  windowDays: number,
): ServicePeriodKpis {
  const days = previousLocalDays(reference, timeZone, windowDays);
  const firstDay = Math.min(...days.keys());

  let income = 0;
  let tenantIncome = 0;
  let completedCount = 0;
  let noShowCount = 0;
  let cancelledCount = 0;
  let totalCount = 0;
  const customers = new Set<string>();
  const customersBefore = new Set<string>();

  for (const booking of bookings) {
    const { dateKey } = getLocalParts(booking.startTime, timeZone);
    const isThisService = booking.serviceId === serviceId;
    if (dateKey < firstDay) {
      if (isThisService && booking.status === "COMPLETED") customersBefore.add(booking.userId);
      continue;
    }
    if (!days.has(dateKey)) continue;
    if (booking.status === "COMPLETED") tenantIncome += booking.price;
    if (!isThisService) continue;
    totalCount += 1;
    if (booking.status === "COMPLETED") {
      completedCount += 1;
      income += booking.price;
    }
    if (booking.status === "NO_SHOW") noShowCount += 1;
    if (booking.status === "CANCELLED") cancelledCount += 1;
    if (OCCUPYING_STATUSES.has(booking.status)) customers.add(booking.userId);
  }

  const returning = [...customers].filter((userId) => customersBefore.has(userId)).length;
  return {
    income: round2(income),
    completedCount,
    averageTicket: completedCount > 0 ? round2(income / completedCount) : null,
    incomeShare: ratio(income, tenantIncome),
    noShowRate: ratio(noShowCount, completedCount + noShowCount),
    cancellationRate: ratio(cancelledCount, totalCount),
    uniqueCustomers: customers.size,
    returningCustomerRate: ratio(returning, customers.size),
  };
}

/**
 * KPIs of one service over the last `windowDays` full local days, and the
 * same figures for the `windowDays` before that (for the deltas).
 *
 * @param bookings - Every booking of the TENANT (needed for `incomeShare`).
 * @param serviceId - The service of the sheet.
 * @param calendar - Tenant timezone (business hours are not used).
 * @param now - Reference instant.
 * @param windowDays - Full local days per period (default: F1's 28).
 */
export function computeServiceKpis(
  bookings: readonly ServiceBookingRecord[],
  serviceId: string,
  calendar: TenantCalendar,
  now: Date,
  windowDays: number = OCCUPANCY_WINDOW_DAYS,
): ServiceKpis {
  const timeZone = resolveTimeZone(calendar.timeZone);
  return {
    windowDays,
    current: periodKpis(bookings, serviceId, timeZone, now, windowDays),
    previous: periodKpis(bookings, serviceId, timeZone, new Date(now.getTime() - windowDays * MS_PER_DAY), windowDays),
  };
}

// --- Who delivers it -----------------------------------------------------------------

export interface ServiceResourceMixEntry {
  resourceId: string;
  resourceName: string;
  bookingCount: number;
  /** Share of this service's occupying bookings in the window. */
  share: number;
  /** `COMPLETED` income in the window. */
  income: number;
}

export interface ServiceResourceMix {
  windowDays: number;
  entries: ServiceResourceMixEntry[];
}

/**
 * Which resources actually delivered this service: occupying bookings of the
 * last `windowDays` (trailing, from `now`) grouped by resource, most booked first.
 *
 * @param bookings - Bookings of THIS service only.
 */
export function computeServiceResourceMix(
  bookings: readonly ServiceBookingRecord[],
  now: Date,
  windowDays: number = SERVICE_RESOURCE_MIX_WINDOW_DAYS,
): ServiceResourceMix {
  const from = now.getTime() - windowDays * MS_PER_DAY;
  const byResource = new Map<string, ServiceResourceMixEntry>();
  let total = 0;

  for (const booking of bookings) {
    const start = booking.startTime.getTime();
    if (start < from || start > now.getTime() || !OCCUPYING_STATUSES.has(booking.status)) continue;
    total += 1;
    const entry = byResource.get(booking.resourceId) ?? {
      resourceId: booking.resourceId,
      resourceName: booking.resourceName,
      bookingCount: 0,
      share: 0,
      income: 0,
    };
    entry.bookingCount += 1;
    if (booking.status === "COMPLETED") entry.income = round2(entry.income + booking.price);
    byResource.set(booking.resourceId, entry);
  }

  return {
    windowDays,
    entries: [...byResource.values()]
      .map((entry) => ({ ...entry, share: ratio(entry.bookingCount, total) ?? 0 }))
      .sort((a, b) => b.bookingCount - a.bookingCount || b.income - a.income),
  };
}

// --- Top customers, agenda, history --------------------------------------------------------

/** Customers with the most `COMPLETED` visits of this service (all time). */
export function computeServiceTopCustomers(bookings: readonly ServiceBookingRecord[]): ResourceTopCustomer[] {
  return computeResourceTopCustomers([...bookings]);
}

export interface ServiceAgendaEntry {
  bookingId: string;
  userId: string;
  customerName: string;
  resourceName: string;
  status: BookingStatus;
  startTime: string;
  endTime: string;
  price: number;
}

function toAgendaEntry(booking: ServiceBookingRecord): ServiceAgendaEntry {
  return {
    bookingId: booking.id,
    userId: booking.userId,
    customerName: booking.contactName ?? booking.userName,
    resourceName: booking.resourceName,
    status: booking.status,
    startTime: booking.startTime.toISOString(),
    endTime: booking.endTime.toISOString(),
    price: booking.price,
  };
}

/** `PENDING`/`CONFIRMED` bookings of the service starting in the next `days` days, soonest first. */
export function computeServiceUpcoming(
  bookings: readonly ServiceBookingRecord[],
  now: Date,
  days: number = SERVICE_AGENDA_DAYS,
): ServiceAgendaEntry[] {
  const until = now.getTime() + days * MS_PER_DAY;
  return bookings
    .filter((b) => SLOT_HOLDING_STATUSES.has(b.status) && b.endTime.getTime() > now.getTime() && b.startTime.getTime() < until)
    .sort((a, b) => a.startTime.getTime() - b.startTime.getTime())
    .map(toAgendaEntry);
}

/** Most recent bookings first, capped at `limit`. */
export function computeServiceHistory(
  bookings: readonly ServiceBookingRecord[],
  limit: number = SERVICE_HISTORY_LIMIT,
): { entries: ServiceAgendaEntry[]; truncated: boolean } {
  const sorted = [...bookings].sort((a, b) => b.startTime.getTime() - a.startTime.getTime());
  return { entries: sorted.slice(0, limit).map(toAgendaEntry), truncated: sorted.length > limit };
}

/** F3 (monthly and weekly `COMPLETED` income) restricted to one service. */
export function computeServiceRevenueTrend(
  bookings: readonly ServiceBookingRecord[],
  calendar: TenantCalendar,
  now: Date,
): RevenueTrend {
  return computeRevenueTrend([...bookings], calendar, now);
}
