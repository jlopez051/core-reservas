import type { BusyInterval } from "@core-reservas/types";
import { localDayNumberIn } from "./booking-advance.rules";

/**
 * Pure rules of the public availability endpoint (Hito 22a). No DB, no
 * `process.env`; unit-tested in `public-availability.rules.test.ts`.
 */

const DAY_MS = 86_400_000;
/** Max distance of any IANA zone from UTC (+14 / -12), rounded up: the read window covers the local day anywhere. */
const ZONE_MARGIN_MS = 15 * 60 * 60 * 1000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * `YYYY-MM-DD` as a day count since the epoch, or `null` if malformed or not a
 * real calendar date (`2026-02-30`).
 */
export function parseLocalDate(value: string): number | null {
  const match = DATE_PATTERN.exec(value);
  if (!match) {
    return null;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return null;
  }
  return utc / DAY_MS;
}

/**
 * Is the local day `dayNumber` one the portal may ask about: from today to
 * `maxDays` days ahead, both on `timeZone`'s calendar (same window as
 * `checkWithinAdvanceLimit`, so the grid never asks for a day it cannot book).
 */
export function isQueryableDay(dayNumber: number, now: Date, timeZone: string, maxDays: number): boolean {
  const daysAhead = dayNumber - localDayNumberIn(now, timeZone);
  return daysAhead >= 0 && daysAhead <= maxDays;
}

/**
 * Instants to read busy intervals for: the UTC day widened by the largest
 * zone offset on each side, so it contains the local day whatever the zone
 * (and DST) is, without zone arithmetic. Extra intervals are harmless: the
 * client only checks overlap with its own slots.
 */
export function availabilityReadWindow(dayNumber: number): { from: Date; to: Date } {
  const start = dayNumber * DAY_MS;
  return { from: new Date(start - ZONE_MARGIN_MS), to: new Date(start + DAY_MS + ZONE_MARGIN_MS) };
}

/**
 * Sorts and merges overlapping or touching intervals into the public list.
 * Merging hides how many bookings make up a busy stretch.
 */
export function mergeBusyIntervals(intervals: readonly { startTime: Date; endTime: Date }[]): BusyInterval[] {
  const sorted = intervals
    .filter((i) => i.endTime.getTime() > i.startTime.getTime())
    .map((i) => ({ start: i.startTime.getTime(), end: i.endTime.getTime() }))
    .sort((a, b) => a.start - b.start);
  const merged: { start: number; end: number }[] = [];
  for (const current of sorted) {
    const last = merged[merged.length - 1];
    if (last && current.start <= last.end) {
      last.end = Math.max(last.end, current.end);
    } else {
      merged.push({ ...current });
    }
  }
  return merged.map((i) => ({ start: new Date(i.start).toISOString(), end: new Date(i.end).toISOString() }));
}
