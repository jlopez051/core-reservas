import { getTodayStatus } from "@/lib/business-hours";
import { MAX_ADVANCE_DAYS } from "@/lib/public-advance";
import { getDayLabelParts } from "@/lib/public-format";
import { isValidTimeZone } from "@/lib/zoned-time";
import { isClosureDay } from "@/lib/closures";
import type { BusinessClosure, PublicBusinessHours } from "@/types/public";
import type { DayOption } from "@/types/mood-components";

/**
 * Every day the portal's day picker offers (Hito 20a), today first. Replaces the native
 * `<input type="date">` of Hito 13 M6 with an explicit list so each Mood can lay the days out its own way
 * (strip, one-day-at-a-time, folder tabs) while sharing ONE source of truth. The range is exactly
 * `0..maxDays` inclusive, the same window `lib/public-advance.ts#getSelectableDateRange` (and the
 * server's `booking-advance.rules.ts`) accept, so no Mood can offer a day the API would reject.
 *
 * @param businessHours the tenant's public business hours
 * @param timeZone the tenant's IANA zone
 * @param now injectable clock (tests)
 * @param maxDays last selectable `daysAhead`, inclusive
 * @param closures the business's closures (Hito 25a): those days are marked closed too
 * @returns the options, or `null` for an invalid `timeZone` (the picker is then omitted, same as before)
 */
export function getDayOptions(
  businessHours: PublicBusinessHours,
  timeZone: string,
  now: Date = new Date(),
  maxDays: number = MAX_ADVANCE_DAYS,
  closures: readonly BusinessClosure[] = [],
): DayOption[] | null {
  if (!isValidTimeZone(timeZone)) {
    return null;
  }
  const options: DayOption[] = [];
  for (let daysAhead = 0; daysAhead <= maxDays; daysAhead++) {
    const parts = getDayLabelParts(now, timeZone, daysAhead);
    if (!parts) {
      return null;
    }
    options.push({
      daysAhead,
      isToday: daysAhead === 0,
      weekdayShort: capitalize(parts.weekday.slice(0, 3)),
      weekday: parts.weekday,
      day: parts.day,
      month: parts.month,
      closed: getTodayStatus(businessHours, timeZone, now, daysAhead) === "closed" || isClosureDay(closures, timeZone, now, daysAhead),
    });
  }
  return options;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
