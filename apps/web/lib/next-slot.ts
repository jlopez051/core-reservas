import type { BusyInterval } from "@core-reservas/types";
import { diagnoseSlots, targetDateString } from "@/lib/business-hours";
import { isClosureDay } from "@/lib/closures";
import { MAX_ADVANCE_DAYS } from "@/lib/public-advance";
import { copy } from "@/lib/public-copy";
import { getDayLabelParts } from "@/lib/public-format";
import { bookableHours } from "@/lib/public-resources";
import { removeBusySlots } from "@/lib/slot-availability";
import type { PublicResourceDto, PublicServiceDto, PublicTenantDto } from "@/types/public";

/**
 * Hito 25b (F6): "Próxima hora para reservar" under the landing's hero buttons. Computed in the visitor's browser from the
 * public availability endpoint the booking page already uses (no endpoint of its own), so the number of requests
 * is capped: days are checked one at a time and the search stops at the first free slot. Pure planning and
 * formatting live here (tested in `next-slot.test.ts`); `components/public/landing/next-slot-line.tsx` fetches.
 */

/** Open days searched (days with bookable hours, today included), within the booking window. */
export const NEXT_SLOT_MAX_DAYS = 4;
/** Resources asked per day, in the order the API lists them. */
export const NEXT_SLOT_MAX_RESOURCES = 3;
/** How long a found slot is reused from `sessionStorage` before searching again. */
export const NEXT_SLOT_CACHE_MS = 10 * 60_000;

/** One resource to ask about on one day: its candidate starts for its shortest service. */
export interface NextSlotCheck {
  resourceId: string;
  durationMin: number;
  slots: string[];
}

export interface NextSlotDay {
  daysAhead: number;
  /** `YYYY-MM-DD` on the business's calendar, the `date` the availability endpoint takes. */
  date: string;
  checks: NextSlotCheck[];
}

/**
 * The days (in order) that could hold a free slot, each with the resources to ask about. A day without bookable
 * hours, a closed day or a resource whose shortest service does not fit that day is left out, so it costs no request.
 * At most {@link NEXT_SLOT_MAX_DAYS} days, looked for up to `maxDays` ahead (the booking window).
 */
export function planNextSlotSearch(
  tenant: Pick<PublicTenantDto, "businessHours" | "timezone" | "closures">,
  resources: readonly PublicResourceDto[],
  services: readonly PublicServiceDto[],
  now: Date = new Date(),
  maxDays: number = MAX_ADVANCE_DAYS,
): NextSlotDay[] {
  const candidates = resources
    .map((resource) => {
      const offered = services.filter((service) => resource.serviceIds === null || resource.serviceIds.includes(service.id));
      return offered.length > 0 ? { resource, durationMin: Math.min(...offered.map((service) => service.durationMin)) } : null;
    })
    .filter((candidate) => candidate !== null)
    .slice(0, NEXT_SLOT_MAX_RESOURCES);
  if (candidates.length === 0) {
    return [];
  }
  const days: NextSlotDay[] = [];
  for (let daysAhead = 0; daysAhead <= maxDays && days.length < NEXT_SLOT_MAX_DAYS; daysAhead++) {
    if (isClosureDay(tenant.closures, tenant.timezone, now, daysAhead)) {
      continue;
    }
    const checks = candidates.flatMap(({ resource, durationMin }) => {
      const diagnosis = diagnoseSlots(bookableHours(tenant.businessHours, resource), durationMin, tenant.timezone, now, daysAhead);
      return diagnosis.kind === "ok" ? [{ resourceId: resource.id, durationMin, slots: diagnosis.slots }] : [];
    });
    if (checks.length > 0) {
      days.push({ daysAhead, date: targetDateString(now, tenant.timezone, daysAhead), checks });
    }
  }
  return days;
}

/** The earliest free `"HH:mm"` among one day's checks, given each resource's busy intervals (`null` = request failed). */
export function earliestFreeSlot(
  day: NextSlotDay,
  busyByResource: ReadonlyArray<readonly BusyInterval[] | null>,
  timeZone: string,
  now: Date,
): string | null {
  let earliest: string | null = null;
  day.checks.forEach((check, index) => {
    const busy = busyByResource[index];
    if (!busy) {
      return;
    }
    const first = removeBusySlots(check.slots, busy, check.durationMin, timeZone, now, day.daysAhead)[0];
    if (first && (earliest === null || first < earliest)) {
      earliest = first;
    }
  });
  return earliest;
}

/** "Próxima hora para reservar: hoy a las 17:30" / "mañana a las 10:00" / "el jueves 8 a las 10:00". */
export function nextSlotText(date: string, slot: string, timeZone: string, now: Date = new Date(), maxDays: number = MAX_ADVANCE_DAYS): string | null {
  for (let daysAhead = 0; daysAhead <= maxDays; daysAhead++) {
    if (targetDateString(now, timeZone, daysAhead) !== date) {
      continue;
    }
    if (daysAhead === 0) return copy("landing.nextSlot.today", { time: slot });
    if (daysAhead === 1) return copy("landing.nextSlot.tomorrow", { time: slot });
    const parts = getDayLabelParts(now, timeZone, daysAhead);
    return parts ? copy("landing.nextSlot.on", { weekday: parts.weekday, day: parts.day, time: slot }) : null;
  }
  return null;
}
