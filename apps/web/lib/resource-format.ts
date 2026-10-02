/**
 * Pure formatting for the resource sheet (Hito 21b). Times of the agenda are
 * shown in the TENANT's zone (`timeZone` from the DTO), not the browser's:
 * a free slot "a las 10:00" must mean 10:00 at the business.
 */

const LOCALE = "es-ES";

/** `"10:30"` in `timeZone`. */
export function formatTimeInZone(iso: string, timeZone: string): string {
  return new Date(iso).toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit", timeZone });
}

/** `"lun 12 oct, 10:30"` in `timeZone`. */
export function formatDayTimeInZone(iso: string, timeZone: string): string {
  return new Date(iso).toLocaleString(LOCALE, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
}

/** `"2 h 30 min"`, `"45 min"`, `"3 h"`. */
export function formatMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/**
 * Change of a rate between two periods, in percentage points, e.g. `"↑ 12 pts"`.
 * `undefined` when either side is missing (no fake "+0").
 */
export function rateDelta(current: number | null, previous: number | null): string | undefined {
  if (current === null || previous === null) return undefined;
  const points = Math.round((current - previous) * 1000) / 10;
  if (points === 0) return "= que antes";
  return `${points > 0 ? "↑" : "↓"} ${Math.abs(points).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} pts`;
}

/**
 * Relative change of an amount between two periods. `undefined` when the
 * previous period is 0 (a "+∞ %" helps nobody).
 */
export function amountDelta(current: number, previous: number): string | undefined {
  if (previous === 0) return undefined;
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return "= que antes";
  return `${pct > 0 ? "↑" : "↓"} ${Math.abs(pct)} %`;
}
