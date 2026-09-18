/**
 * Pure `Intl`-based helpers to read and build wall-clock times in an explicit
 * IANA time zone (`Tenant.timezone`), independent of the device's own zone
 * (Hito 9, `docs/hitos/09h_fix_business_hours.md`). No dependencies. Used by
 * `lib/business-hours.ts` (portal slot grid, evaluated on the TENANT's clock)
 * and `lib/business-hours-check.ts` (dashboard out-of-hours warning).
 *
 * Mirrors the reading half of `apps/api/src/validation/business-hours.rules.ts`
 * (KEEP IN SYNC): `apps/web` and `apps/api` share no runtime code.
 */

/** Weekday keys of `Tenant.businessHours` (`mon`..`sun`). */
export type ZonedWeekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

/** What a zone's wall clock shows for one instant. */
export interface ZonedParts {
  year: number;
  /** `1..12`. */
  month: number;
  /** `1..31`. */
  day: number;
  weekday: ZonedWeekday;
  /** Minutes since local midnight, `0..1439`. */
  minuteOfDay: number;
}

const MINUTES_PER_HOUR = 60;
const MS_PER_MINUTE = 60_000;

const formatterCache = new Map<string, Intl.DateTimeFormat>();

/** Cached formatter for a zone; throws `RangeError` for an unknown IANA name. */
function getFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(timeZone);
  if (cached) {
    return cached;
  }
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    weekday: "short",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  });
  formatterCache.set(timeZone, formatter);
  return formatter;
}

/** `true` if `timeZone` is a zone name this runtime's `Intl` understands. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    getFormatter(timeZone);
    return true;
  } catch (error) {
    if (error instanceof RangeError) {
      return false;
    }
    throw error;
  }
}

/**
 * Wall-clock reading of `instant` in `timeZone`.
 *
 * @throws RangeError if `timeZone` is not a valid IANA name (check with {@link isValidTimeZone}).
 */
export function getZonedParts(instant: Date, timeZone: string): ZonedParts {
  const values: Record<string, string> = {};
  for (const part of getFormatter(timeZone).formatToParts(instant)) {
    values[part.type] = part.value;
  }
  // `h23` yields 0..23; `% 24` only guards engines that still emit "24" at midnight.
  const hour = Number(values.hour) % 24;
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    weekday: values.weekday.slice(0, 3).toLowerCase() as ZonedWeekday,
    minuteOfDay: hour * MINUTES_PER_HOUR + Number(values.minute),
  };
}

/** Offset (ms) such that `wall-clock-as-if-UTC = instant + offset`, at `instantMs`. */
function offsetAt(instantMs: number, timeZone: string): number {
  const parts = getZonedParts(new Date(instantMs), timeZone);
  const wallAsUtc = Date.UTC(parts.year, parts.month - 1, parts.day, 0, parts.minuteOfDay);
  // The instant is compared at minute resolution (the formatter has none below it).
  return wallAsUtc - Math.floor(instantMs / MS_PER_MINUTE) * MS_PER_MINUTE;
}

/**
 * The instant at which `timeZone`'s wall clock reads `year-month-day` at
 * `minuteOfDay`. DST-aware (two-pass offset refinement). In a skipped
 * (spring-forward) hour no such instant exists and the result is the instant
 * one hour later on the wall clock; in a repeated (fall-back) hour one of the two
 * instants that read that wall time is returned (in practice the later one; a
 * portal slot inside that single hour is an accepted edge, both are valid).
 *
 * @param month - `1..12`.
 * @throws RangeError if `timeZone` is not a valid IANA name.
 */
export function zonedWallTimeToInstant(
  year: number,
  month: number,
  day: number,
  minuteOfDay: number,
  timeZone: string,
): Date {
  const wallAsUtc = Date.UTC(year, month - 1, day, 0, minuteOfDay);
  const firstGuess = wallAsUtc - offsetAt(wallAsUtc, timeZone);
  const secondGuess = wallAsUtc - offsetAt(firstGuess, timeZone);
  // If the two disagree we are next to a transition; prefer a candidate whose
  // wall clock really reads the requested time, when there is one.
  if (secondGuess !== firstGuess) {
    const reads = (ms: number): boolean => {
      const parts = getZonedParts(new Date(ms), timeZone);
      return parts.day === day && parts.minuteOfDay === minuteOfDay;
    };
    return new Date(reads(secondGuess) ? secondGuess : reads(firstGuess) ? firstGuess : secondGuess);
  }
  return new Date(secondGuess);
}
