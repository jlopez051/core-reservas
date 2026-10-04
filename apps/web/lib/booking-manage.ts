import type { BookingStatus } from "@core-reservas/types";
import { calendarDayNumber } from "@/lib/business-hours";
import { getZonedParts, isValidTimeZone } from "@/lib/zoned-time";

/**
 * Pure helpers of the customer's booking link page `/{slug}/reserva/{token}` (Hito 22a). No words here
 * (those live in `lib/public-copy.ts`); only the path and the date parts in the business's zone.
 */

/** Variables of `manage.when` / `manage.cancel.deadline`: an instant on the business's clock, in Spanish. */
export interface ManagedWhenParts {
  weekday: string;
  day: string;
  month: string;
  time: string;
}

/**
 * `iso` on `timeZone`'s clock (`viernes`, `18`, `septiembre`, `10:30`). The business's zone, never the
 * device's: the booking happens at the business. `null` for an unparseable instant or unknown zone.
 */
export function getManagedWhenParts(iso: string, timeZone: string): ManagedWhenParts | null {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime()) || !isValidTimeZone(timeZone)) {
    return null;
  }
  const values: Record<string, string> = {};
  const formatter = new Intl.DateTimeFormat("es-ES", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  for (const part of formatter.formatToParts(instant)) {
    values[part.type] = part.value;
  }
  return { weekday: values.weekday, day: values.day, month: values.month, time: `${values.hour}:${values.minute}` };
}

/** Portal path of a booking link; the token is already URL-safe but is encoded anyway. */
export function bookingManagePath(slug: string, token: string): string {
  return `/${encodeURIComponent(slug)}/reserva/${encodeURIComponent(token)}`;
}

/** `tel:` href for a free-text phone from the landing (keeps digits and a leading `+`). `null` if no digit. */
export function telHref(phone: string): string | null {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 0) {
    return null;
  }
  return `tel:${trimmed.startsWith("+") ? "+" : ""}${digits}`;
}

/** Copy key suffix of each status; finished states share a neutral word (no blame for a no-show). */
export type ManagedStatusKey = `manage.status.${BookingStatus}`;

export function managedStatusKey(status: BookingStatus): ManagedStatusKey {
  return `manage.status.${status}`;
}

/**
 * Hito 26d: the day the "Cambiar la hora" picker opens on: the booking's own day on the business's clock,
 * as days from today. `0` (today) when the booking is in the past, beyond `maxDays`, or the zone is invalid.
 */
export function initialRescheduleDaysAhead(startIso: string, timeZone: string, now: Date, maxDays: number): number {
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime()) || !isValidTimeZone(timeZone)) {
    return 0;
  }
  const days = calendarDayNumber(getZonedParts(start, timeZone)) - calendarDayNumber(getZonedParts(now, timeZone));
  return days >= 0 && days <= maxDays ? days : 0;
}
