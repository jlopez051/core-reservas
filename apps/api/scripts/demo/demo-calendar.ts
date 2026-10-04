import type { DayWindow, WeekHours, WeekdayKey } from "./demo-content";

/**
 * Calendar helpers for the demo seed. Dates are `YYYY-MM-DD` strings of the
 * business calendar; instants are built from them with the tenant's IANA
 * zone through `Intl` (no dependencies), so DST changes land correctly.
 */

const WEEKDAYS: WeekdayKey[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export const MS_PER_MINUTE = 60_000;
export const MS_PER_DAY = 86_400_000;

/** `YYYY-MM-DD` of `instant` on the wall calendar of `timeZone`. */
export function localDate(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
}

export function addDays(ymd: string, days: number): string {
  const date = new Date(`${ymd}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function weekdayOf(ymd: string): WeekdayKey {
  return WEEKDAYS[new Date(`${ymd}T12:00:00Z`).getUTCDay()];
}

export function monthOf(ymd: string): number {
  return Number(ymd.slice(5, 7));
}

export function yearOf(ymd: string): number {
  return Number(ymd.slice(0, 4));
}

/** `"HH:mm"` to minutes after midnight. */
export function toMinutes(hhmm: string): number {
  const [hours, minutes] = hhmm.split(":").map(Number);
  return hours * 60 + minutes;
}

/** Offset of `timeZone` from UTC at `instant`, in milliseconds (positive east of Greenwich). */
function zoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const value = (type: Intl.DateTimeFormatPartTypes): number => Number(parts.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute"), value("second"));
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** The instant at which the wall clock of `timeZone` reads `ymd` + `minutes` after midnight. */
export function zonedInstant(ymd: string, minutes: number, timeZone: string): Date {
  const [year, month, day] = ymd.split("-").map(Number);
  const guess = Date.UTC(year, month - 1, day, Math.floor(minutes / 60), minutes % 60);
  const first = zoneOffsetMs(new Date(guess), timeZone);
  const second = zoneOffsetMs(new Date(guess - first), timeZone);
  return new Date(guess - second);
}

/** Opening window of one day where both the business and the resource are open, or `null`. */
export function dayWindow(ymd: string, business: WeekHours, own: WeekHours | null): { open: number; close: number } | null {
  const key = weekdayOf(ymd);
  const outer: DayWindow | null = business[key];
  const inner: DayWindow | null = own === null ? outer : own[key];
  if (outer === null || inner === null) {
    return null;
  }
  const open = Math.max(toMinutes(outer.open), toMinutes(inner.open));
  const close = Math.min(toMinutes(outer.close), toMinutes(inner.close));
  return close > open ? { open, close } : null;
}

/** Easter Sunday (Gregorian, anonymous algorithm) as `YYYY-MM-DD`. */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Public holidays of the city of València for `year` (national + Comunitat Valenciana + local). */
export function valenciaHolidays(year: number): Array<{ date: string; label: string }> {
  const easter = easterSunday(year);
  const fixed: Array<[string, string]> = [
    ["01-01", "Año Nuevo"],
    ["01-06", "Reyes"],
    ["01-22", "San Vicente Mártir"],
    ["03-19", "San José"],
    ["05-01", "Día del Trabajo"],
    ["06-24", "San Juan"],
    ["08-15", "Asunción"],
    ["10-09", "Día de la Comunitat Valenciana"],
    ["10-12", "Fiesta Nacional"],
    ["11-01", "Todos los Santos"],
    ["12-06", "Día de la Constitución"],
    ["12-08", "Inmaculada Concepción"],
    ["12-25", "Navidad"],
  ];
  return [
    ...fixed.map(([monthDay, label]) => ({ date: `${year}-${monthDay}`, label })),
    { date: addDays(easter, -2), label: "Viernes Santo" },
    { date: addDays(easter, 1), label: "Lunes de Pascua" },
  ];
}

/** Deterministic PRNG (mulberry32): the same seed always builds the same business. */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}

export function pickWeighted<T>(rng: () => number, items: readonly T[], weight: (item: T) => number): T | null {
  const total = items.reduce((sum, item) => sum + Math.max(0, weight(item)), 0);
  if (total <= 0) {
    return null;
  }
  let target = rng() * total;
  for (const item of items) {
    target -= Math.max(0, weight(item));
    if (target < 0) {
      return item;
    }
  }
  return items[items.length - 1];
}

export function randomInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}
