import {
  WEEKDAYS,
  checkWithinBusinessHours,
  readWindow,
  type BusinessHoursCheck,
  type BusinessHoursWindow,
  type Weekday,
} from "./business-hours.rules";
import { isValidBusinessHoursShape } from "./tenant.rules";

/**
 * Pure availability rules of one `Resource` (Hito 21c,
 * `docs/hitos/21c_recursos_fase2.md`): which services it offers, its own
 * weekly hours and its time off. No Prisma, no HTTP; the booking service and
 * the resource sheet call these with plain data.
 *
 * - Services: a resource with NO configured service offers every service of
 *   its tenant (so rows created before Hito 21c behave exactly as before).
 * - Hours: `Resource.workingHours` has the same shape as
 *   `Tenant.businessHours`. `null` means "the business hours". When both
 *   exist, the bookable window of a day is their intersection.
 * - Time off: half-open `[startTime, endTime)` intervals, like bookings.
 */

/** Weekly hours normalized to one window (or `null` = closed) per weekday. */
export type WeeklyHours = Record<Weekday, BusinessHoursWindow | null>;

/** A period the resource cannot be booked. */
export interface TimeOffInterval {
  startTime: Date;
  endTime: Date;
}

/** Max length of `ResourceTimeOff.reason`. */
export const TIME_OFF_REASON_MAX_LENGTH = 120;
/** Longest single time-off period accepted (a year), to catch typos in the year. */
export const TIME_OFF_MAX_DAYS = 366;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Does the resource offer this service?
 *
 * @param offeredServiceIds - `ResourceService.serviceId` rows of the resource.
 * @param serviceId - The service of the booking.
 * @returns `true` when the list is empty (offers everything) or contains it.
 */
export function resourceOffersService(offeredServiceIds: readonly string[], serviceId: string): boolean {
  return offeredServiceIds.length === 0 || offeredServiceIds.includes(serviceId);
}

function minutesToHHmm(minutes: number): string {
  const h = Math.floor(minutes / 60)
    .toString()
    .padStart(2, "0");
  const m = (minutes % 60).toString().padStart(2, "0");
  return `${h}:${m}`;
}

/**
 * The hours a resource can actually be booked: each weekday's business
 * window intersected with the resource's own window.
 *
 * @param businessHours - Raw `Tenant.businessHours` (untrusted JSON).
 * @param workingHours - Raw `Resource.workingHours`; `null`/`undefined` = business hours.
 * @returns One window or `null` (closed) per weekday. Readable by `readWindow`.
 */
export function effectiveWeeklyHours(businessHours: unknown, workingHours: unknown): WeeklyHours {
  const result = {} as WeeklyHours;
  for (const weekday of WEEKDAYS) {
    const business = readWindow(businessHours, weekday);
    if (!business) {
      result[weekday] = null;
      continue;
    }
    if (workingHours === null || workingHours === undefined) {
      result[weekday] = business.window;
      continue;
    }
    const own = readWindow(workingHours, weekday);
    const openMin = own ? Math.max(business.openMin, own.openMin) : 0;
    const closeMin = own ? Math.min(business.closeMin, own.closeMin) : 0;
    result[weekday] = own && closeMin > openMin ? { open: minutesToHHmm(openMin), close: minutesToHHmm(closeMin) } : null;
  }
  return result;
}

/**
 * Is `[start, end)` inside the resource's own hours? A resource without own
 * hours (`null`) accepts any time here: the business hours are a separate
 * check, applied only to the public portal.
 *
 * @param workingHours - Raw `Resource.workingHours`.
 * @param timeZone - `Tenant.timezone`.
 * @returns Same result shape as `checkWithinBusinessHours`.
 */
export function checkWithinResourceHours(
  workingHours: unknown,
  timeZone: string,
  start: Date,
  end: Date,
): BusinessHoursCheck {
  if (workingHours === null || workingHours === undefined) {
    return { within: true };
  }
  return checkWithinBusinessHours(workingHours, timeZone, start, end);
}

/**
 * First time-off period that overlaps `[start, end)`, or `null`.
 * Touching intervals (`end === timeOff.startTime`) do not overlap.
 */
export function findOverlappingTimeOff<T extends TimeOffInterval>(timeOffs: readonly T[], start: Date, end: Date): T | null {
  const from = start.getTime();
  const to = end.getTime();
  return timeOffs.find((t) => t.startTime.getTime() < to && t.endTime.getTime() > from) ?? null;
}

/** Why a time-off period is not acceptable. */
export type TimeOffProblem = "INVALID_INTERVAL" | "TOO_LONG" | "REASON_TOO_LONG";

/**
 * Validates a new time-off period.
 *
 * @returns `null` when valid, else the first problem found.
 */
export function validateTimeOff(start: Date, end: Date, reason: string | null | undefined): TimeOffProblem | null {
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end.getTime() <= start.getTime()) {
    return "INVALID_INTERVAL";
  }
  if (end.getTime() - start.getTime() > TIME_OFF_MAX_DAYS * MS_PER_DAY) {
    return "TOO_LONG";
  }
  if (reason !== null && reason !== undefined && reason.trim().length > TIME_OFF_REASON_MAX_LENGTH) {
    return "REASON_TOO_LONG";
  }
  return null;
}

/**
 * Minutes of `[windowStart, windowEnd)` covered by time off (overlapping
 * periods are counted once).
 */
export function timeOffMinutesWithin(timeOffs: readonly TimeOffInterval[], windowStart: number, windowEnd: number): number {
  const clipped = timeOffs
    .map((t) => ({ start: Math.max(t.startTime.getTime(), windowStart), end: Math.min(t.endTime.getTime(), windowEnd) }))
    .filter((t) => t.end > t.start)
    .sort((a, b) => a.start - b.start);
  let covered = 0;
  let cursor = windowStart;
  for (const interval of clipped) {
    const from = Math.max(cursor, interval.start);
    if (interval.end > from) {
      covered += interval.end - from;
      cursor = interval.end;
    }
  }
  return Math.round(covered / 60_000);
}

/**
 * Shape check for a new `Resource.workingHours`: the `Tenant.businessHours`
 * shape, every open day a forward window (`close > open`) and at least one
 * open day. "Same as the business" is sent as `null`, never as `{}`.
 */
export function isValidWorkingHours(value: unknown): boolean {
  if (!isValidBusinessHoursShape(value)) {
    return false;
  }
  const days = Object.entries(value as Record<string, unknown>);
  const openDays = days.filter(([, hours]) => hours !== null);
  return openDays.length > 0 && openDays.every(([day]) => readWindow(value, day as Weekday) !== null);
}
