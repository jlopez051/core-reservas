import type { BookingStatus } from "@prisma/client";
import { getLocalParts, readWindow, type Weekday } from "./business-hours.rules";
import { ACTIVE_BOOKING_STATUSES } from "./booking.rules";
import { DEFAULT_RECURRENCE_WINDOW_DAYS, type FinanceBookingRecord } from "./finance-analytics.rules";
import {
  OCCUPANCY_WINDOW_DAYS,
  computeOccupancy,
  previousLocalDays,
  resolveTimeZone,
  type FinanceResourceRecord,
  type Occupancy,
  type OccupancyByWeekday,
  type TenantCalendar,
} from "./finance-insights.rules";
import { effectiveWeeklyHours, timeOffMinutesWithin, type TimeOffInterval } from "./resource-availability.rules";

/**
 * Pure calculation layer for the per-resource sheet (`/resources/[id]`,
 * Hito 21b, `docs/hitos/21b_ficha_recursos.md`). Same "pure rule + test"
 * contract as the Finanzas rules: tenant-scoped plain data in, a `now: Date`
 * the caller controls, no Prisma, no HTTP.
 *
 * Occupancy and income reuse `computeOccupancy` (F1 of Finanzas) restricted
 * to one resource, so the sheet and the Finanzas panel always show the same
 * figure for the same resource while it has no own hours and no time off.
 * Since Hito 21c (`docs/hitos/21c_recursos_fase2.md`) the available time of
 * a resource is its {@link ResourceSchedule}: the business hours intersected
 * with its own hours, minus its time off. The Finanzas panel still uses the
 * business hours for every resource.
 */

/** When one resource can work (Hito 21c). */
export interface ResourceSchedule {
  /** Raw `Resource.workingHours`; `null` = business hours. */
  workingHours: unknown;
  /** Its time-off periods (any that may touch the windows computed). */
  timeOffs: TimeOffInterval[];
}

/** A resource with no own hours and no time off (behaves as before Hito 21c). */
export const DEFAULT_RESOURCE_SCHEDULE: ResourceSchedule = { workingHours: null, timeOffs: [] };

/** The calendar of one resource: same zone, its effective weekly hours. */
function resourceCalendar(calendar: TenantCalendar, schedule: ResourceSchedule): TenantCalendar {
  if (schedule.workingHours === null || schedule.workingHours === undefined) {
    return calendar;
  }
  return { timeZone: calendar.timeZone, businessHours: effectiveWeeklyHours(calendar.businessHours, schedule.workingHours) };
}

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_DAY = 24 * 60 * MS_PER_MINUTE;
const NOON_MINUTE_OF_DAY = 12 * 60;
/** Today's free time starts at the next multiple of this, not at `now`'s second. */
const FREE_SLOT_ROUNDING_MINUTES = 5;

/** Days ahead covered by "Próximas reservas" and "Huecos libres". */
export const RESOURCE_AGENDA_DAYS = 7;
/** Shorter free intervals are not worth showing as a "hueco". */
export const RESOURCE_MIN_FREE_SLOT_MINUTES = 15;
/** "Servicios que presta" looks back this far (more stable than 4 weeks). */
export const RESOURCE_SERVICE_MIX_WINDOW_DAYS = DEFAULT_RECURRENCE_WINDOW_DAYS;
export const RESOURCE_TOP_CUSTOMERS_LIMIT = 5;
/** Rows of history sent to the sheet; the page paginates them locally. */
export const RESOURCE_HISTORY_LIMIT = 200;

/** Statuses that used the resource's time (same set as F1). */
const OCCUPYING_STATUSES: ReadonlySet<BookingStatus> = new Set<BookingStatus>(["CONFIRMED", "COMPLETED", "NO_SHOW"]);
/** Statuses that still hold a future slot (same set the booking overlap check uses). */
const SLOT_HOLDING_STATUSES: ReadonlySet<BookingStatus> = new Set<BookingStatus>(ACTIVE_BOOKING_STATUSES);

/** A booking of ONE resource, with the names the sheet displays. */
export interface ResourceBookingRecord extends FinanceBookingRecord {
  serviceName: string;
  /** `User.name` (the CRM record the sheet links to). */
  userName: string;
  /** Name typed for this booking (`Booking.contactName`), if any. */
  contactName: string | null;
}

// --- KPIs ------------------------------------------------------------------------

export interface ResourcePeriodKpis {
  /** `null` when the tenant has no opening hours. */
  occupancyRate: number | null;
  bookedHours: number;
  /** `COMPLETED` income. "Ingreso", never margin. */
  income: number;
  completedCount: number;
  averageTicket: number | null;
  /** `NO_SHOW / (COMPLETED + NO_SHOW)`; `null` with no attended-or-missed bookings. */
  noShowRate: number | null;
  /** Distinct customers with an occupying booking in the period. */
  uniqueCustomers: number;
  /** Share of those customers who had a `COMPLETED` visit with this resource before the period. */
  returningCustomerRate: number | null;
}

export interface ResourceKpis {
  windowDays: number;
  occupancyStatus: Occupancy["status"];
  current: ResourcePeriodKpis;
  previous: ResourcePeriodKpis;
  /** Current period, Monday first. */
  byWeekday: OccupancyByWeekday[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator > 0 ? Math.round((numerator / denominator) * 10_000) / 10_000 : null;
}

/**
 * Minutes of time off that fall inside the open window of each of the
 * `windowDays` full local days before `reference`, by weekday.
 */
function timeOffMinutesByWeekday(
  calendar: TenantCalendar,
  timeOffs: readonly TimeOffInterval[],
  reference: Date,
  windowDays: number,
): Map<Weekday, number> {
  const result = new Map<Weekday, number>();
  if (timeOffs.length === 0) return result;
  const timeZone = resolveTimeZone(calendar.timeZone);
  const today = getLocalParts(reference, timeZone);
  const minuteStart = reference.getTime() - (reference.getTime() % MS_PER_MINUTE);
  const noonToday = minuteStart + (NOON_MINUTE_OF_DAY - today.minuteOfDay) * MS_PER_MINUTE;
  for (let offset = 1; offset <= windowDays; offset += 1) {
    const noon = noonToday - offset * MS_PER_DAY;
    const parts = getLocalParts(new Date(noon), timeZone);
    const window = readWindow(calendar.businessHours, parts.weekday);
    if (!window) continue;
    const open = localMinuteToInstant(noon, window.openMin, timeZone);
    const close = localMinuteToInstant(noon, window.closeMin, timeZone);
    const minutes = timeOffMinutesWithin(timeOffs, open, close);
    if (minutes > 0) result.set(parts.weekday, (result.get(parts.weekday) ?? 0) + minutes);
  }
  return result;
}

/**
 * `computeOccupancy` of ONE resource on its own calendar, with its time off
 * taken out of the available time. Without time off in the window the
 * figures are exactly `computeOccupancy`'s.
 */
function resourceOccupancy(
  bookings: FinanceBookingRecord[],
  resource: FinanceResourceRecord,
  calendar: TenantCalendar,
  schedule: ResourceSchedule,
  reference: Date,
  windowDays: number,
): Occupancy {
  const own = resourceCalendar(calendar, schedule);
  const occupancy = computeOccupancy(bookings, [resource], own, reference, windowDays);
  const off = timeOffMinutesByWeekday(own, schedule.timeOffs, reference, windowDays);
  if (off.size === 0 || occupancy.status !== "ok") return occupancy;

  const byWeekday = occupancy.byWeekday.map((entry) => {
    const available = Math.max(0, entry.availableHours * 60 - (off.get(entry.weekday) ?? 0));
    return {
      ...entry,
      availableHours: Math.round(available / 6) / 10,
      occupancyRate: ratio(entry.bookedHours * 60, available),
    };
  });
  const totalOff = [...off.values()].reduce((sum, minutes) => sum + minutes, 0);
  const available = Math.max(0, occupancy.availableHours * 60 - totalOff);
  const rate = ratio(occupancy.bookedHours * 60, available);
  return {
    ...occupancy,
    availableHours: Math.round(available / 6) / 10,
    occupancyRate: rate,
    incomePerAvailableHour: available > 0 ? round2(occupancy.incomeGenerated / (available / 60)) : null,
    byWeekday,
    byResource: occupancy.byResource.map((entry) => ({ ...entry, occupancyRate: rate })),
  };
}

function periodKpis(
  bookings: ResourceBookingRecord[],
  resource: FinanceResourceRecord,
  calendar: TenantCalendar,
  schedule: ResourceSchedule,
  reference: Date,
  windowDays: number,
): { kpis: ResourcePeriodKpis; occupancy: Occupancy } {
  const occupancy = resourceOccupancy(bookings, resource, calendar, schedule, reference, windowDays);
  const timeZone = resolveTimeZone(calendar.timeZone);
  const days = previousLocalDays(reference, timeZone, windowDays);
  const firstDay = Math.min(...days.keys());

  let completedCount = 0;
  let noShowCount = 0;
  const customers = new Set<string>();
  const customersBefore = new Set<string>();

  for (const booking of bookings) {
    const { dateKey } = getLocalParts(booking.startTime, timeZone);
    if (dateKey < firstDay) {
      if (booking.status === "COMPLETED") customersBefore.add(booking.userId);
      continue;
    }
    if (!days.has(dateKey)) continue;
    if (booking.status === "COMPLETED") completedCount += 1;
    if (booking.status === "NO_SHOW") noShowCount += 1;
    if (OCCUPYING_STATUSES.has(booking.status)) customers.add(booking.userId);
  }

  const returning = [...customers].filter((userId) => customersBefore.has(userId)).length;
  const byResource = occupancy.byResource[0];
  const income = byResource?.incomeGenerated ?? 0;

  return {
    occupancy,
    kpis: {
      occupancyRate: byResource?.occupancyRate ?? null,
      bookedHours: byResource?.bookedHours ?? 0,
      income,
      completedCount,
      averageTicket: completedCount > 0 ? round2(income / completedCount) : null,
      noShowRate: ratio(noShowCount, completedCount + noShowCount),
      uniqueCustomers: customers.size,
      returningCustomerRate: ratio(returning, customers.size),
    },
  };
}

/**
 * KPIs of one resource over the last `windowDays` full local days, and the
 * same figures for the `windowDays` before that (for the deltas).
 *
 * @param bookings - Every booking of THIS resource (any status, any date).
 * @param resource - The resource (active or not: its own history still counts).
 * @param calendar - Tenant timezone and raw `businessHours`.
 * @param schedule - The resource's own hours and time off (Hito 21c).
 * @param now - Reference instant.
 * @param windowDays - Full local days per period (default: F1's 28).
 * @returns Current and previous period KPIs plus occupancy by weekday.
 */
export function computeResourceKpis(
  bookings: ResourceBookingRecord[],
  resource: FinanceResourceRecord,
  calendar: TenantCalendar,
  schedule: ResourceSchedule,
  now: Date,
  windowDays: number = OCCUPANCY_WINDOW_DAYS,
): ResourceKpis {
  const current = periodKpis(bookings, resource, calendar, schedule, now, windowDays);
  const previous = periodKpis(
    bookings,
    resource,
    calendar,
    schedule,
    new Date(now.getTime() - windowDays * MS_PER_DAY),
    windowDays,
  );
  return {
    windowDays,
    occupancyStatus: current.occupancy.status,
    current: current.kpis,
    previous: previous.kpis,
    byWeekday: current.occupancy.byWeekday,
  };
}

// --- Services mix ------------------------------------------------------------------

export interface ResourceServiceMixEntry {
  serviceId: string;
  serviceName: string;
  bookingCount: number;
  /** Share of this resource's occupying bookings in the window. */
  share: number;
  /** `COMPLETED` income in the window. */
  income: number;
}

export interface ResourceServiceMix {
  windowDays: number;
  entries: ResourceServiceMixEntry[];
}

/**
 * Which services this resource actually delivered: occupying bookings of the
 * last `windowDays` (trailing, from `now`) grouped by service, most booked first.
 */
export function computeResourceServiceMix(
  bookings: ResourceBookingRecord[],
  now: Date,
  windowDays: number = RESOURCE_SERVICE_MIX_WINDOW_DAYS,
): ResourceServiceMix {
  const from = now.getTime() - windowDays * MS_PER_DAY;
  const byService = new Map<string, ResourceServiceMixEntry>();
  let total = 0;

  for (const booking of bookings) {
    const start = booking.startTime.getTime();
    if (start < from || start > now.getTime() || !OCCUPYING_STATUSES.has(booking.status)) continue;
    total += 1;
    const entry = byService.get(booking.serviceId) ?? {
      serviceId: booking.serviceId,
      serviceName: booking.serviceName,
      bookingCount: 0,
      share: 0,
      income: 0,
    };
    entry.bookingCount += 1;
    if (booking.status === "COMPLETED") entry.income = round2(entry.income + booking.price);
    byService.set(booking.serviceId, entry);
  }

  return {
    windowDays,
    entries: [...byService.values()]
      .map((entry) => ({ ...entry, share: ratio(entry.bookingCount, total) ?? 0 }))
      .sort((a, b) => b.bookingCount - a.bookingCount || b.income - a.income),
  };
}

// --- Top customers -------------------------------------------------------------------

export interface ResourceTopCustomer {
  userId: string;
  name: string;
  visitCount: number;
  income: number;
  lastVisitAt: string;
}

/** Customers with the most `COMPLETED` visits with this resource (all time). */
export function computeResourceTopCustomers(
  bookings: ResourceBookingRecord[],
  limit: number = RESOURCE_TOP_CUSTOMERS_LIMIT,
): ResourceTopCustomer[] {
  const byUser = new Map<string, { name: string; visitCount: number; income: number; lastVisit: number }>();
  for (const booking of bookings) {
    if (booking.status !== "COMPLETED") continue;
    const entry = byUser.get(booking.userId) ?? { name: booking.userName, visitCount: 0, income: 0, lastVisit: 0 };
    entry.visitCount += 1;
    entry.income = round2(entry.income + booking.price);
    entry.lastVisit = Math.max(entry.lastVisit, booking.startTime.getTime());
    byUser.set(booking.userId, entry);
  }
  return [...byUser.entries()]
    .map(([userId, entry]) => ({
      userId,
      name: entry.name,
      visitCount: entry.visitCount,
      income: entry.income,
      lastVisitAt: new Date(entry.lastVisit).toISOString(),
    }))
    .sort((a, b) => b.visitCount - a.visitCount || b.income - a.income)
    .slice(0, limit);
}

// --- Agenda: upcoming bookings and free slots ----------------------------------------------

export interface ResourceAgendaEntry {
  bookingId: string;
  userId: string;
  customerName: string;
  serviceName: string;
  status: BookingStatus;
  startTime: string;
  endTime: string;
  price: number;
}

function toAgendaEntry(booking: ResourceBookingRecord): ResourceAgendaEntry {
  return {
    bookingId: booking.id,
    userId: booking.userId,
    customerName: booking.contactName ?? booking.userName,
    serviceName: booking.serviceName,
    status: booking.status,
    startTime: booking.startTime.toISOString(),
    endTime: booking.endTime.toISOString(),
    price: booking.price,
  };
}

/** `PENDING`/`CONFIRMED` bookings starting in the next `days` days, soonest first. */
export function computeResourceUpcoming(
  bookings: ResourceBookingRecord[],
  now: Date,
  days: number = RESOURCE_AGENDA_DAYS,
): ResourceAgendaEntry[] {
  const until = now.getTime() + days * MS_PER_DAY;
  return bookings
    .filter((b) => SLOT_HOLDING_STATUSES.has(b.status) && b.endTime.getTime() > now.getTime() && b.startTime.getTime() < until)
    .sort((a, b) => a.startTime.getTime() - b.startTime.getTime())
    .map(toAgendaEntry);
}

/** Most recent bookings first, capped at `limit`. */
export function computeResourceHistory(
  bookings: ResourceBookingRecord[],
  limit: number = RESOURCE_HISTORY_LIMIT,
): { entries: ResourceAgendaEntry[]; truncated: boolean } {
  const sorted = [...bookings].sort((a, b) => b.startTime.getTime() - a.startTime.getTime());
  return { entries: sorted.slice(0, limit).map(toAgendaEntry), truncated: sorted.length > limit };
}

export interface ResourceFreeSlot {
  startTime: string;
  endTime: string;
}

export interface ResourceDayAvailability {
  /** `YYYY-MM-DD`, local to the tenant. */
  date: string;
  weekday: Weekday;
  isOpen: boolean;
  /** Opening minutes still ahead of `now` that day. */
  openMinutes: number;
  freeMinutes: number;
  slots: ResourceFreeSlot[];
}

function formatDateKey(dateKey: number): string {
  const year = Math.floor(dateKey / 10_000);
  const month = Math.floor(dateKey / 100) % 100;
  const day = dateKey % 100;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Instant of local `minuteOfDay` on the local day containing `noonInstant`.
 * One correction step absorbs a DST jump between noon and that minute.
 */
function localMinuteToInstant(noonInstant: number, minuteOfDay: number, timeZone: string): number {
  const noon = getLocalParts(new Date(noonInstant), timeZone);
  let instant = noonInstant + (minuteOfDay - noon.minuteOfDay) * MS_PER_MINUTE;
  const check = getLocalParts(new Date(instant), timeZone);
  if (check.dateKey === noon.dateKey && check.minuteOfDay !== minuteOfDay) {
    instant += (minuteOfDay - check.minuteOfDay) * MS_PER_MINUTE;
  }
  return instant;
}

/**
 * Free intervals of one resource for today and the next `days - 1` local
 * days: its effective window (business ∩ own hours, Hito 21c) minus its
 * `PENDING`/`CONFIRMED` bookings and time off, and minus the part of today
 * already gone. Intervals shorter than `minMinutes` are dropped.
 */
export function computeResourceFreeSlots(
  bookings: ResourceBookingRecord[],
  calendar: TenantCalendar,
  schedule: ResourceSchedule,
  now: Date,
  days: number = RESOURCE_AGENDA_DAYS,
  minMinutes: number = RESOURCE_MIN_FREE_SLOT_MINUTES,
): ResourceDayAvailability[] {
  const timeZone = resolveTimeZone(calendar.timeZone);
  const today = getLocalParts(now, timeZone);
  // `minuteOfDay` drops seconds, so anchor on the whole minute or every
  // instant below would carry `now`'s seconds.
  const nowMinute = now.getTime() - (now.getTime() % MS_PER_MINUTE);
  const noonToday = nowMinute + (NOON_MINUTE_OF_DAY - today.minuteOfDay) * MS_PER_MINUTE;
  const roundingMs = FREE_SLOT_ROUNDING_MINUTES * MS_PER_MINUTE;
  const startFrom = Math.ceil(now.getTime() / roundingMs) * roundingMs;
  const own = resourceCalendar(calendar, schedule);
  const holding = [
    ...bookings.filter((b) => SLOT_HOLDING_STATUSES.has(b.status)),
    ...schedule.timeOffs,
  ]
    .map((b) => ({ start: b.startTime.getTime(), end: b.endTime.getTime() }))
    .sort((a, b) => a.start - b.start);

  const result: ResourceDayAvailability[] = [];
  for (let offset = 0; offset < days; offset += 1) {
    const noon = noonToday + offset * MS_PER_DAY;
    const parts = getLocalParts(new Date(noon), timeZone);
    const window = readWindow(own.businessHours, parts.weekday);
    if (!window) {
      result.push({ date: formatDateKey(parts.dateKey), weekday: parts.weekday, isOpen: false, openMinutes: 0, freeMinutes: 0, slots: [] });
      continue;
    }

    const open = Math.max(localMinuteToInstant(noon, window.openMin, timeZone), startFrom);
    const close = localMinuteToInstant(noon, window.closeMin, timeZone);
    const slots: ResourceFreeSlot[] = [];
    let cursor = open;
    let freeMs = 0;
    const pushSlot = (from: number, to: number) => {
      if (to - from >= minMinutes * MS_PER_MINUTE) {
        slots.push({ startTime: new Date(from).toISOString(), endTime: new Date(to).toISOString() });
        freeMs += to - from;
      }
    };
    for (const interval of holding) {
      if (interval.end <= cursor || interval.start >= close) continue;
      if (interval.start > cursor) pushSlot(cursor, interval.start);
      cursor = Math.max(cursor, interval.end);
      if (cursor >= close) break;
    }
    if (cursor < close) pushSlot(cursor, close);

    result.push({
      date: formatDateKey(parts.dateKey),
      weekday: parts.weekday,
      isOpen: true,
      openMinutes: Math.max(0, Math.round((close - open) / MS_PER_MINUTE)),
      freeMinutes: Math.round(freeMs / MS_PER_MINUTE),
      slots,
    });
  }
  return result;
}

// --- List page summary -----------------------------------------------------------------

export interface ResourceSummary {
  resourceId: string;
  occupancyRate: number | null;
  income: number;
  nextBookingAt: string | null;
  upcomingCount: number;
}

/**
 * One row per ACTIVE resource for the `/resources` table: occupancy and
 * income of the F1 window (on each resource's own schedule, Hito 21c), and
 * the next `PENDING`/`CONFIRMED` booking.
 *
 * @param schedules - Schedule by resource id; missing = business hours, no time off.
 */
export function computeResourceSummaries(
  bookings: FinanceBookingRecord[],
  activeResources: FinanceResourceRecord[],
  calendar: TenantCalendar,
  schedules: ReadonlyMap<string, ResourceSchedule>,
  now: Date,
): { windowDays: number; occupancyStatus: Occupancy["status"]; resources: ResourceSummary[] } {
  const occupancy = computeOccupancy(bookings, activeResources, calendar, now);
  const byId = new Map(
    activeResources.map((resource) => {
      const own = resourceOccupancy(
        bookings,
        resource,
        calendar,
        schedules.get(resource.id) ?? DEFAULT_RESOURCE_SCHEDULE,
        now,
        occupancy.windowDays,
      );
      return [resource.id, own.byResource[0]] as const;
    }),
  );
  const until = now.getTime() + RESOURCE_AGENDA_DAYS * MS_PER_DAY;
  const next = new Map<string, number>();
  const upcoming = new Map<string, number>();

  for (const booking of bookings) {
    const start = booking.startTime.getTime();
    if (!SLOT_HOLDING_STATUSES.has(booking.status) || start < now.getTime()) continue;
    const current = next.get(booking.resourceId);
    if (current === undefined || start < current) next.set(booking.resourceId, start);
    if (start < until) upcoming.set(booking.resourceId, (upcoming.get(booking.resourceId) ?? 0) + 1);
  }

  return {
    windowDays: occupancy.windowDays,
    occupancyStatus: occupancy.status,
    resources: activeResources.map((resource) => {
      const entry = byId.get(resource.id);
      const nextStart = next.get(resource.id);
      return {
        resourceId: resource.id,
        occupancyRate: entry?.occupancyRate ?? null,
        income: entry?.incomeGenerated ?? 0,
        nextBookingAt: nextStart === undefined ? null : new Date(nextStart).toISOString(),
        upcomingCount: upcoming.get(resource.id) ?? 0,
      };
    }),
  };
}
