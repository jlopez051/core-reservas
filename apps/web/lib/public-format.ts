import { getZonedParts, isValidTimeZone } from "@/lib/zoned-time";
import { calendarDayNumber, dayNumberToCalendarDate } from "@/lib/business-hours";

/**
 * Pure presentation helpers for the public portal (Hito 12 M5). Nothing here
 * carries user-facing WORDS (those live in `lib/public-copy.ts`); this module
 * only formats data and groups slots.
 */

const PRICE_FORMATTER = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Formats `Service.price` (a numeric string on the wire) as `35,00`. Returns
 * `null` for a price of exactly 0 (`10b` S4: a free service shows only its
 * duration, never "0,00 EUR" next to "Se paga en el negocio"). An unparseable
 * value is returned untouched rather than hidden.
 */
export function formatServicePrice(price: string): string | null {
  const value = Number.parseFloat(price);
  if (!Number.isFinite(value)) {
    return price;
  }
  return value === 0 ? null : PRICE_FORMATTER.format(value);
}

/** Day parts of `instant` on the tenant's clock, in Spanish (`viernes`, `18`, `septiembre`). */
export interface DayLabelParts {
  weekday: string;
  day: string;
  month: string;
}

/**
 * `step2.dayLabel` variables for a TARGET day on `timeZone`'s clock (`10b` H8: the day is the TENANT's,
 * not the device's). `null` for an unknown zone (the caller then simply omits the date; the grid is empty
 * anyway in that case).
 *
 * @param daysAhead - Hito 13 M6, same semantics as `lib/business-hours.ts#generateTimeSlots`'s parameter
 *   of the same name: whole TENANT-calendar days from `now`. Default `0` = today (pre-M6 behaviour,
 *   unchanged). Resolved via the exact same day-count arithmetic as the slot grid
 *   (`lib/business-hours.ts#calendarDayNumber`) so the two can never disagree on which calendar date
 *   "the selected day" is; the target date is then formatted as a fixed UTC-midnight instant with
 *   `timeZone: "UTC"` — its weekday/day/month no longer depend on re-reading any zone, since the Y/M/D was
 *   already resolved on the TENANT's clock.
 */
export function getDayLabelParts(now: Date, timeZone: string, daysAhead = 0): DayLabelParts | null {
  if (!isValidTimeZone(timeZone)) {
    return null;
  }
  const local = getZonedParts(now, timeZone);
  const todayNumber = calendarDayNumber({ year: local.year, month: local.month, day: local.day });
  const target = dayNumberToCalendarDate(todayNumber + daysAhead);
  const targetAsUtcMidnight = new Date(Date.UTC(target.year, target.month - 1, target.day));
  const values: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).formatToParts(
    targetAsUtcMidnight,
  )) {
    values[part.type] = part.value;
  }
  return { weekday: values.weekday, day: values.day, month: values.month };
}

/** First hour (24 h) that counts as "Tarde" when grouping slots. */
export const AFTERNOON_STARTS_AT_HOUR = 14;

/**
 * Splits `"HH:mm"` slots into morning (`< 14:00`) and afternoon (`>= 14:00`),
 * preserving order. The portal only renders group headings when BOTH are
 * non-empty (a single group needs no label).
 */
export function splitSlotsByPartOfDay(slots: readonly string[]): { morning: string[]; afternoon: string[] } {
  const morning: string[] = [];
  const afternoon: string[] = [];
  for (const slot of slots) {
    (Number(slot.slice(0, 2)) < AFTERNOON_STARTS_AT_HOUR ? morning : afternoon).push(slot);
  }
  return { morning, afternoon };
}

/** Upper-cases the first character (`hoy a las 11:00` -> `Hoy a las 11:00`). */
export function capitalizeFirst(text: string): string {
  return text.length === 0 ? text : text.charAt(0).toUpperCase() + text.slice(1);
}
