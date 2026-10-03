import { copy } from "@/lib/public-copy";
import { targetDateString } from "@/lib/business-hours";
import { getZonedParts, isValidTimeZone } from "@/lib/zoned-time";
import type { BusinessClosure } from "@/types/public";

/**
 * Hito 25a (F7): the periods the business is closed, on the public side. Dates are `YYYY-MM-DD` on the
 * business's calendar, both ends inclusive, so plain string comparison orders them. Pure and unit-tested
 * (`lib/closures.test.ts`). The API applies the same rule to public booking requests
 * (`apps/api/src/validation/closure.rules.ts`).
 */

/** Days ahead a closure starts being announced on the landing's notice bar. */
export const CLOSURE_NOTICE_DAYS = 21;

const DAY_MS = 86_400_000;

/** `date` moved `days` calendar days (`YYYY-MM-DD` in, `YYYY-MM-DD` out). */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The closure covering `date`, or `null`. */
export function closureOn(closures: readonly BusinessClosure[], date: string): BusinessClosure | null {
  return closures.find((closure) => closure.startsOn <= date && date <= closure.endsOn) ?? null;
}

/**
 * Is the target day (`daysAhead` days from `now` on the business's calendar) inside a closure. `false` for an
 * unknown zone: the slot grid is empty for such a business anyway.
 */
export function isClosureDay(closures: readonly BusinessClosure[], timeZone: string, now: Date, daysAhead: number): boolean {
  if (closures.length === 0 || !isValidTimeZone(timeZone)) {
    return false;
  }
  return closureOn(closures, targetDateString(now, timeZone, daysAhead)) !== null;
}

const DAY_MONTH = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", timeZone: "UTC" });
const DAY_ONLY = new Intl.DateTimeFormat("es-ES", { day: "numeric", timeZone: "UTC" });

function dayMonth(date: string): string {
  return DAY_MONTH.format(new Date(`${date}T00:00:00Z`));
}

/** Both ends of a range: "10" / "23 de agosto" in the same month, "30 de julio" / "2 de agosto" otherwise. */
function rangeEnds(startsOn: string, endsOn: string): { start: string; end: string } {
  const sameMonth = startsOn.slice(0, 7) === endsOn.slice(0, 7);
  return { start: sameMonth ? DAY_ONLY.format(new Date(`${startsOn}T00:00:00Z`)) : dayMonth(startsOn), end: dayMonth(endsOn) };
}

/**
 * The sentence the notice bar shows for the business's closures, or `null`: the ongoing closure ("Cerrado hasta
 * el 26 de diciembre."), else the next one starting within {@link CLOSURE_NOTICE_DAYS} days ("Cerramos del 24 al
 * 26 de diciembre."). The business's own label goes first ("Vacaciones. Cerramos..."). Adjacent or overlapping
 * periods are announced as one, so a closure split in two never reads as reopening in between.
 */
export function closureNotice(closures: readonly BusinessClosure[], timeZone: string, now: Date = new Date()): string | null {
  if (closures.length === 0 || !isValidTimeZone(timeZone)) {
    return null;
  }
  const today = targetDateString(now, timeZone, 0);
  const sorted = [...closures].filter((closure) => closure.endsOn >= today).sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  const first = sorted[0];
  if (!first || first.startsOn > addDays(today, CLOSURE_NOTICE_DAYS)) {
    return null;
  }
  let endsOn = first.endsOn;
  for (const next of sorted.slice(1)) {
    if (next.startsOn > addDays(endsOn, 1)) {
      break;
    }
    endsOn = next.endsOn > endsOn ? next.endsOn : endsOn;
  }

  let notice: string;
  if (first.startsOn <= today) {
    notice = copy("closure.notice.ongoing", { end: dayMonth(endsOn) });
  } else if (first.startsOn === endsOn) {
    notice = copy("closure.notice.day", { start: dayMonth(endsOn) });
  } else {
    notice = copy("closure.notice.range", rangeEnds(first.startsOn, endsOn));
  }
  const label = first.label?.trim().replace(/[.:;,\s]+$/u, "");
  return label ? copy("closure.notice.labelled", { label, notice }) : notice;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The closures stored in `Tenant.configJson.closures`, for the dashboard (which reads the raw `configJson`). Entries
 * that do not look like a period are dropped; the API validated the list when it was saved.
 */
export function parseClosures(configJson: unknown): BusinessClosure[] {
  if (configJson === null || typeof configJson !== "object" || Array.isArray(configJson)) {
    return [];
  }
  const raw = (configJson as Record<string, unknown>).closures;
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((entry: unknown) => {
    if (entry === null || typeof entry !== "object") return [];
    const { startsOn, endsOn, label } = entry as Record<string, unknown>;
    if (typeof startsOn !== "string" || typeof endsOn !== "string" || !ISO_DATE.test(startsOn) || !ISO_DATE.test(endsOn) || endsOn < startsOn) {
      return [];
    }
    return [{ startsOn, endsOn, label: typeof label === "string" && label.trim() ? label.trim() : null }];
  });
}

/** The closure covering the business-calendar day `instant` falls on, or `null` (also for an unknown zone). */
export function closureAtInstant(closures: readonly BusinessClosure[], timeZone: string, instant: Date): BusinessClosure | null {
  if (closures.length === 0 || !isValidTimeZone(timeZone) || Number.isNaN(instant.getTime())) {
    return null;
  }
  const { year, month, day } = getZonedParts(instant, timeZone);
  return closureOn(closures, `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
}
