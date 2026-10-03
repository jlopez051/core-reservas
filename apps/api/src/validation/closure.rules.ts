import type { BusinessClosure } from "@core-reservas/types";
import { isIsoDate } from "./landing.rules";
import { localDayNumberIn } from "./booking-advance.rules";

/**
 * Pure rules of the business closures (Hito 25a, F7). No DB, no `process.env`; unit-tested in
 * `closure.rules.test.ts`. Dates are `YYYY-MM-DD` on the tenant's calendar and both ends are inclusive, so
 * plain string comparison orders them.
 */

export const CLOSURE_LIMITS = {
  /** Periods stored at once (past ones included until the business deletes them). */
  count: 24,
  label: 60,
  /** Longest single period, in days: a longer closure is a business that is not taking bookings at all. */
  spanDays: 120,
} as const;

const DAY_MS = 86_400_000;

/** Number of days `startsOn..endsOn` covers, both inclusive (`1` for a one-day closure). */
export function closureSpanDays(startsOn: string, endsOn: string): number {
  return Math.round((Date.parse(`${endsOn}T00:00:00Z`) - Date.parse(`${startsOn}T00:00:00Z`)) / DAY_MS) + 1;
}

/** Is `value` a real calendar date (`2026-02-30` is not). */
export function isClosureDate(value: string): boolean {
  return isIsoDate(value);
}

/** `YYYY-MM-DD` of the local day `instant` falls on in `timeZone`, or `null` for an unknown zone. */
export function localDateIn(instant: Date, timeZone: string): string | null {
  try {
    return new Date(localDayNumberIn(instant, timeZone) * DAY_MS).toISOString().slice(0, 10);
  } catch {
    return null;
  }
}

/** The closure covering the local date `date`, or `null`. */
export function closureOn(closures: readonly BusinessClosure[], date: string): BusinessClosure | null {
  return closures.find((closure) => closure.startsOn <= date && date <= closure.endsOn) ?? null;
}

/**
 * Closures that still matter to a customer on `today` (ongoing or ahead), sorted by start. What the public
 * DTO sends: past closures say nothing useful and only reveal the business's history.
 */
export function upcomingClosures(closures: readonly BusinessClosure[], today: string): BusinessClosure[] {
  return closures.filter((closure) => closure.endsOn >= today).sort((a, b) => a.startsOn.localeCompare(b.startsOn));
}

/**
 * Does a public booking starting at `start` fall on a closed day of the business. The day is read on the
 * tenant's calendar; the business-hours rule already rejects a booking that crosses local midnight, so the
 * start's day is the booking's day. An unknown zone answers `false`: the opening-hours check rejects that
 * tenant's requests on its own.
 */
export function isClosedAt(closures: readonly BusinessClosure[], timeZone: string, start: Date): boolean {
  const date = localDateIn(start, timeZone);
  return date !== null && closureOn(closures, date) !== null;
}
