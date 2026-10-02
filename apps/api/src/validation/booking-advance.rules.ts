/**
 * Pure rule for the maximum advance of a PUBLIC booking (Hito 12 M2, finding
 * F-1). No DB, no `process.env`, no dependencies (`Intl` only), so it is
 * unit-tested in `booking-advance.rules.test.ts`.
 *
 * Semantics: the limit is counted in LOCAL CALENDAR DAYS of `Tenant.timezone`,
 * not in rolling hours. With `maxDays = 14`, any start on today+14 (local) is
 * accepted through its last minute and today+15 (local) is rejected. A rolling
 * `now + 336h` cut-off would reject the afternoon slots of the last offered day
 * (the portal offers whole days, not "up to this hour"). Computed with whole-day
 * arithmetic on the local Y/M/D, so DST changes cannot shift the boundary.
 *
 * A start in the past is NOT judged here (a separate clock-tolerance rule
 * already rejects it): `daysAhead` may be negative and passes.
 */

/** Why a start is beyond the advance limit. */
export type AdvanceLimitCheck =
  | { within: true; daysAhead: number }
  | { within: false; reason: "TOO_FAR_AHEAD"; daysAhead: number };

const formatterCache = new Map<string, Intl.DateTimeFormat>();

/** Cached numeric Y/M/D formatter for a zone; throws `RangeError` if the IANA name is unknown. */
function getFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(timeZone);
  if (cached) {
    return cached;
  }
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
  formatterCache.set(timeZone, formatter);
  return formatter;
}

/** Local calendar date of `instant` in `timeZone` as a day count since the epoch (UTC-midnight based). */
function localDayNumber(instant: Date, timeZone: string): number {
  const values: Record<string, string> = {};
  for (const part of getFormatter(timeZone).formatToParts(instant)) {
    values[part.type] = part.value;
  }
  return Math.floor(Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day)) / 86_400_000);
}

/**
 * Today's local calendar date on `timeZone` as a day count since the epoch
 * (Hito 22a, public availability). Unknown zone: `UTC`, same fallback as
 * {@link daysAheadInTimeZone}.
 */
export function localDayNumberIn(instant: Date, timeZone: string): number {
  try {
    return localDayNumber(instant, timeZone);
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    return localDayNumber(instant, "UTC");
  }
}

/**
 * Whole local calendar days from `now` to `start`, both read on `timeZone`.
 * An unknown zone falls back to `UTC` (the opening-hours rule, which runs
 * next, rejects an unusable zone anyway; this rule must not throw).
 *
 * @param start - Requested booking start.
 * @param now - Current instant (a parameter so tests control it).
 * @param timeZone - `Tenant.timezone` (free text in the DB, may be invalid).
 * @returns `0` for the same local day, `1` for tomorrow, negative for the past.
 */
export function daysAheadInTimeZone(start: Date, now: Date, timeZone: string): number {
  let zone = timeZone;
  try {
    getFormatter(zone);
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    zone = "UTC";
  }
  return localDayNumber(start, zone) - localDayNumber(now, zone);
}

/**
 * Decides whether `start` is within `maxDays` local days from `now`.
 *
 * @param start - Requested booking start. An invalid `Date` is judged
 *   `TOO_FAR_AHEAD` (fail closed) rather than throwing.
 * @param now - Current instant.
 * @param timeZone - `Tenant.timezone`.
 * @param maxDays - Non-negative whole days (`0` = same local day only).
 */
export function checkWithinAdvanceLimit(start: Date, now: Date, timeZone: string, maxDays: number): AdvanceLimitCheck {
  if (Number.isNaN(start.getTime()) || Number.isNaN(now.getTime())) {
    return { within: false, reason: "TOO_FAR_AHEAD", daysAhead: Number.NaN };
  }
  const daysAhead = daysAheadInTimeZone(start, now, timeZone);
  return daysAhead > maxDays ? { within: false, reason: "TOO_FAR_AHEAD", daysAhead } : { within: true, daysAhead };
}
