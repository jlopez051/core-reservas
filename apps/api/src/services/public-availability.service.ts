import type { Tenant } from "@prisma/client";
import type { PublicAvailabilityDto } from "@core-reservas/types";
import { bookingRepository } from "../repositories/booking.repository";
import { resourceRepository } from "../repositories/resource.repository";
import { NotFoundError, ValidationError } from "../errors/domain-error";
import { parseMaxAdvanceDays } from "../config/security-config";
import {
  availabilityReadWindow,
  isQueryableDay,
  mergeBusyIntervals,
  parseLocalDate,
} from "../validation/public-availability.rules";
import type { PublicAvailabilityQuery } from "../schemas/public-availability.schema";

/** Same advance window as public booking creation (`PUBLIC_BOOKING_MAX_ADVANCE_DAYS`, default 14). */
const MAX_ADVANCE_DAYS = parseMaxAdvanceDays(process.env.PUBLIC_BOOKING_MAX_ADVANCE_DAYS);

/**
 * Real availability for the public portal (Hito 22a, finding B6 of the
 * project study; gate 4.4 approved by the founder on 2026-10-02). The portal
 * already knows the bookable HOURS (business ∩ resource, `GET .../resources`);
 * this adds what is TAKEN: active (`PENDING`/`CONFIRMED`) bookings and time
 * off of one resource around one local day, merged so neither the reason nor
 * the number of bookings shows. No customer data ever leaves here.
 */
export const publicAvailabilityService = {
  /**
   * @param tenant - Resolved by `resolvePublicTenant` (active, by slug).
   * @param query - Validated `{resourceId, date}`.
   * @param now - Current instant (injectable).
   * @throws ValidationError for an impossible date or one outside today..today+max.
   * @throws NotFoundError for a resource that is not an active one of this tenant.
   */
  async getAvailability(tenant: Tenant, query: PublicAvailabilityQuery, now: Date = new Date()): Promise<PublicAvailabilityDto> {
    const dayNumber = parseLocalDate(query.date);
    if (dayNumber === null || !isQueryableDay(dayNumber, now, tenant.timezone, MAX_ADVANCE_DAYS)) {
      throw new ValidationError("date is not a bookable day.");
    }

    const resource = await resourceRepository.findById(query.resourceId);
    if (!resource || resource.tenantId !== tenant.id || !resource.isActive) {
      throw new NotFoundError(`Resource '${query.resourceId}' not found.`);
    }

    const { from, to } = availabilityReadWindow(dayNumber);
    const [bookings, timeOffs] = await Promise.all([
      bookingRepository.findOverlapping(resource.id, from, to),
      bookingRepository.findOverlappingTimeOff(resource.id, from, to),
    ]);

    return { resourceId: resource.id, date: query.date, busy: mergeBusyIntervals([...bookings, ...timeOffs]) };
  },
};
