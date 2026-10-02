import { getZonedParts, isValidTimeZone, zonedWallTimeToInstant } from "@/lib/zoned-time";

/**
 * Time off of a resource (Hito 21c): form values to the instants the API
 * takes, and instants back to a short label. Both on the TENANT's clock, like
 * the rest of the resource sheet, never the browser's.
 */

const LOCALE = "es-ES";
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Values of the time-off form: whole days, or a start and end time. */
export interface TimeOffFormValues {
  allDay: boolean;
  /** `YYYY-MM-DD`. */
  fromDate: string;
  /** `YYYY-MM-DD`, inclusive when `allDay`. */
  toDate: string;
  /** `HH:mm`, used when not `allDay`. */
  fromTime: string;
  toTime: string;
}

export type TimeOffRange = { ok: true; startTime: string; endTime: string } | { ok: false; message: string };

function parseDate(value: string): { year: number; month: number; day: number } | null {
  const match = DATE.exec(value);
  return match ? { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) } : null;
}

function parseTime(value: string): number | null {
  const match = TIME.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/**
 * Form values to `{ startTime, endTime }` ISO strings. Whole days go from
 * 00:00 of the first day to 00:00 of the day after the last one.
 */
export function timeOffRangeFromForm(values: TimeOffFormValues, timeZone: string): TimeOffRange {
  if (!isValidTimeZone(timeZone)) return { ok: false, message: "La zona horaria del negocio no es válida." };
  const from = parseDate(values.fromDate);
  const to = parseDate(values.toDate);
  if (!from || !to) return { ok: false, message: "Indica las dos fechas." };

  let start: Date;
  let end: Date;
  if (values.allDay) {
    start = zonedWallTimeToInstant(from.year, from.month, from.day, 0, timeZone);
    // Day after `to`, via UTC calendar arithmetic (no DST involved).
    const next = new Date(Date.UTC(to.year, to.month - 1, to.day + 1));
    end = zonedWallTimeToInstant(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), 0, timeZone);
  } else {
    const fromMinute = parseTime(values.fromTime);
    const toMinute = parseTime(values.toTime);
    if (fromMinute === null || toMinute === null) return { ok: false, message: "Indica las dos horas." };
    start = zonedWallTimeToInstant(from.year, from.month, from.day, fromMinute, timeZone);
    end = zonedWallTimeToInstant(to.year, to.month, to.day, toMinute, timeZone);
  }
  if (end.getTime() <= start.getTime()) {
    return { ok: false, message: "El final debe ser posterior al inicio." };
  }
  return { ok: true, startTime: start.toISOString(), endTime: end.toISOString() };
}

function dayLabel(instant: Date, timeZone: string): string {
  return instant.toLocaleDateString(LOCALE, { weekday: "short", day: "numeric", month: "short", timeZone });
}

function timeLabel(instant: Date, timeZone: string): string {
  return instant.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit", timeZone });
}

/**
 * `"lun 12 oct – vie 16 oct"` for whole days, `"lun 12 oct, 10:00–12:00"`
 * within one day, `"lun 12 oct, 10:00 – mar 13 oct, 12:00"` otherwise.
 */
export function formatTimeOffRange(startIso: string, endIso: string, timeZone: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const startParts = getZonedParts(start, timeZone);
  const endParts = getZonedParts(end, timeZone);
  if (startParts.minuteOfDay === 0 && endParts.minuteOfDay === 0) {
    // Whole days: the last day is the one before `end`.
    const lastDay = new Date(end.getTime() - 60 * 60 * 1000);
    const first = dayLabel(start, timeZone);
    const last = dayLabel(lastDay, timeZone);
    return first === last ? first : `${first} – ${last}`;
  }
  const sameDay =
    startParts.year === endParts.year && startParts.month === endParts.month && startParts.day === endParts.day;
  if (sameDay) {
    return `${dayLabel(start, timeZone)}, ${timeLabel(start, timeZone)}–${timeLabel(end, timeZone)}`;
  }
  return `${dayLabel(start, timeZone)}, ${timeLabel(start, timeZone)} – ${dayLabel(end, timeZone)}, ${timeLabel(end, timeZone)}`;
}
