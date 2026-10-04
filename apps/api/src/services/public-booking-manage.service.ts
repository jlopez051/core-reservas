import { BookingStatus } from "@prisma/client";
import { bookingRepository } from "../repositories/booking.repository";
import { tenantRepository } from "../repositories/tenant.repository";
import { serviceRepository } from "../repositories/service.repository";
import { resourceRepository } from "../repositories/resource.repository";
import { userRepository } from "../repositories/user.repository";
import {
  BookingTooFarAheadError,
  CustomerCancelNotAllowedError,
  CustomerRescheduleNotAllowedError,
  NotFoundError,
  OutsideBusinessHoursError,
  ValidationError,
} from "../errors/domain-error";
import { resolveBookingLinkSecret } from "../config/security-config";
import { verifyBookingLinkToken } from "../utils/booking-link-token";
import { checkCustomerCancel } from "../validation/customer-cancel.rules";
import { resolveBookingContactName } from "../validation/booking-contact-name.rules";
import { readLandingConfig } from "../schemas/landing.schema";
import { readClosures } from "../schemas/closures.schema";
import { checkWithinBusinessHours } from "../validation/business-hours.rules";
import { checkWithinAdvanceLimit } from "../validation/booking-advance.rules";
import { checkReschedule, rescheduledStatus } from "../validation/booking-reschedule.rules";
import { isClosedAt } from "../validation/closure.rules";
import { parseMaxAdvanceDays } from "../config/security-config";
import { buildBookingManageToken } from "../utils/booking-link-url";
import { hasWhatsAppConsent } from "../validation/whatsapp.rules";
import { moveBooking } from "./booking.service";
import { notificationService } from "./notification.service";
import type { ManagedBookingDto, ManagedBookingRescheduleResult } from "@core-reservas/types";
import type { RescheduleManagedBookingInput } from "../schemas/public-booking-link.schema";

export type { ManagedBookingDto } from "@core-reservas/types";

/** Same advance cap as a new public booking (`PUBLIC_BOOKING_MAX_ADVANCE_DAYS`, default 14). */
const MAX_ADVANCE_DAYS = parseMaxAdvanceDays(process.env.PUBLIC_BOOKING_MAX_ADVANCE_DAYS);

const NOT_FOUND_MESSAGE = "Booking link not found.";

/**
 * Business logic of the customer's booking link (Hito 22a, gates 4.3 + 4.4
 * approved by the founder on 2026-10-02): read the booking and cancel it.
 * The token (`utils/booking-link-token.ts`) is the only credential; an
 * invalid, expired or foreign token and a booking of an inactive tenant all
 * give the same `404`.
 */
export const publicBookingManageService = {
  /**
   * @param token - Raw `:token` path segment.
   * @param now - Current time (injectable).
   * @throws NotFoundError for any token or booking that cannot be shown.
   */
  async getManagedBooking(token: string, now: Date = new Date()): Promise<ManagedBookingDto> {
    const { booking, tenant } = await loadByToken(token, now);
    return toDto(booking, tenant, now);
  },

  /**
   * Cancels the booking (`PENDING`/`CONFIRMED` -> `CANCELLED`) when the
   * customer is still inside the cancellation window, then emails the
   * business's admins (fire-and-forget). Compare-and-swap on the status, so a
   * simultaneous change by the business wins cleanly.
   *
   * @throws NotFoundError for any token or booking that cannot be shown.
   * @throws CustomerCancelNotAllowedError when the booking is no longer
   *   active or the deadline has passed.
   */
  async cancelManagedBooking(token: string, now: Date = new Date()): Promise<ManagedBookingDto> {
    const { booking, tenant } = await loadByToken(token, now);
    const check = checkCustomerCancel(booking.status, booking.startTime, now);
    if (!check.allowed) {
      throw new CustomerCancelNotAllowedError(
        check.reason === "TOO_LATE"
          ? "The cancellation window for this booking has closed."
          : "This booking can no longer be cancelled.",
      );
    }

    const updated = await bookingRepository.updateStatus(booking.tenantId, booking.id, booking.status, BookingStatus.CANCELLED);
    if (!updated) {
      throw new CustomerCancelNotAllowedError("This booking changed while cancelling it.");
    }
    console.log(`[public-booking-link] cancelled by customer tenantId=${tenant.id} bookingId=${booking.id}`);

    const [service, user] = await Promise.all([
      serviceRepository.findById(updated.serviceId),
      userRepository.findById(updated.userId),
    ]);
    // Hito 22a: written receipt for the customer (fire-and-forget, logged in the CRM).
    void notificationService.sendCustomerCancellationReceipt({
      tenantId: tenant.id,
      bookingId: updated.id,
      userId: updated.userId,
      contactName: updated.contactName,
      serviceId: updated.serviceId,
      startTime: updated.startTime,
    });
    if (service) {
      void notificationService.sendBookingCancelledByCustomerNotification({
        tenant,
        service,
        customerName: resolveBookingContactName(updated, user?.name ?? ""),
        bookingId: updated.id,
        startTime: updated.startTime,
      });
    }

    return toDto(updated, tenant, now);
  },

  /**
   * Moves the booking to another time chosen by the customer (Hito 26d, gate
   * 4.4 approved by the founder on 2026-10-04). Same resource and service; the
   * booking goes back to `PENDING` so the business confirms the new time, and
   * every active admin gets an email (fire-and-forget).
   *
   * Checks, in order: token (`404`); the cancellation window is still open
   * (`409 RESCHEDULE_NOT_ALLOWED`, same 24 h as cancelling); the new time is
   * not past (`400`) and differs from the current one (`400`); the advance cap
   * (`400 BOOKING_TOO_FAR_AHEAD`); business hours and closures
   * (`400 OUTSIDE_BUSINESS_HOURS`), the same portal-only rules as a new public
   * booking; then `moveBooking` (resource hours, overlaps without itself, time
   * off; `409`).
   *
   * @param token - Raw `:token` path segment.
   * @param input - `{ startTime }`.
   * @param now - Current time (injectable).
   * @returns The updated DTO and the new link token.
   */
  async rescheduleManagedBooking(
    token: string,
    input: RescheduleManagedBookingInput,
    now: Date = new Date(),
  ): Promise<ManagedBookingRescheduleResult> {
    const { booking, tenant } = await loadByToken(token, now);
    const window = checkCustomerCancel(booking.status, booking.startTime, now);
    if (!window.allowed) {
      throw new CustomerRescheduleNotAllowedError(
        window.reason === "TOO_LATE"
          ? "The window to change this booking has closed."
          : "This booking can no longer be changed.",
      );
    }
    const check = checkReschedule(booking.status, booking.startTime, input.startTime, now);
    if (!check.allowed) {
      if (check.reason === "NOT_ACTIVE") {
        throw new CustomerRescheduleNotAllowedError("This booking can no longer be changed.");
      }
      throw new ValidationError(check.reason === "IN_PAST" ? "La nueva hora debe ser futura." : "La reserva ya es a esa hora.");
    }

    const advanceCheck = checkWithinAdvanceLimit(input.startTime, now, tenant.timezone, MAX_ADVANCE_DAYS);
    if (!advanceCheck.within) {
      throw new BookingTooFarAheadError(
        "La fecha elegida queda demasiado lejos para solicitarla ahora. Elige un horario más próximo.",
      );
    }
    const newEnd = new Date(input.startTime.getTime() + (booking.endTime.getTime() - booking.startTime.getTime()));
    const hoursCheck = checkWithinBusinessHours(tenant.businessHours, tenant.timezone, input.startTime, newEnd);
    if (!hoursCheck.within) {
      console.warn(`[public-booking-link] reschedule outside business hours tenantId=${tenant.id} reason=${hoursCheck.reason}`);
      throw new OutsideBusinessHoursError(
        "El horario elegido queda fuera del horario de apertura del negocio. Elige otro horario.",
      );
    }
    if (isClosedAt(readClosures(tenant.configJson), tenant.timezone, input.startTime)) {
      console.warn(`[public-booking-link] reschedule outside business hours tenantId=${tenant.id} reason=CLOSURE`);
      throw new OutsideBusinessHoursError("El negocio está cerrado el día elegido. Elige otra fecha.");
    }

    const moved = await moveBooking(booking, input.startTime, rescheduledStatus(booking.status, true));
    console.log(`[public-booking-link] rescheduled by customer tenantId=${tenant.id} bookingId=${moved.id}`);

    const [service, user] = await Promise.all([
      serviceRepository.findById(moved.serviceId),
      userRepository.findById(moved.userId),
    ]);
    if (service) {
      void notificationService.sendBookingRescheduledByCustomerNotification({
        tenant,
        service,
        customerName: resolveBookingContactName(moved, user?.name ?? ""),
        bookingId: moved.id,
        previousStartTime: booking.startTime,
        startTime: moved.startTime,
      });
    }

    return { booking: await toDto(moved, tenant, now), manageToken: buildBookingManageToken(moved.id, moved.startTime) };
  },

  /**
   * WhatsApp fase 1 (gate 4.4 approved by the founder on 2026-10-04): the customer stops WhatsApp notices of this
   * business from their booking link. Records `whatsappOptOutAt` on the customer (all their bookings with this
   * business); email notices go on. Idempotent; works at any time while the link is valid. The link can only
   * withdraw the consent, never give it.
   *
   * @throws NotFoundError for any token or booking that cannot be shown.
   */
  async optOutOfWhatsApp(token: string, now: Date = new Date()): Promise<ManagedBookingDto> {
    const { booking, tenant } = await loadByToken(token, now);
    const customer = await userRepository.findById(booking.userId);
    if (customer && hasWhatsAppConsent(customer)) {
      await userRepository.update(tenant.id, customer.id, { whatsappOptOutAt: now });
    }
    return toDto(booking, tenant, now);
  },
};

async function loadByToken(token: string, now: Date) {
  const bookingId = verifyBookingLinkToken(token, now, resolveBookingLinkSecret(process.env));
  if (!bookingId) {
    throw new NotFoundError(NOT_FOUND_MESSAGE);
  }
  const booking = await bookingRepository.findById(bookingId);
  if (!booking) {
    throw new NotFoundError(NOT_FOUND_MESSAGE);
  }
  const tenant = await tenantRepository.findById(booking.tenantId);
  if (!tenant || !tenant.isActive) {
    throw new NotFoundError(NOT_FOUND_MESSAGE);
  }
  return { booking, tenant };
}

async function toDto(
  booking: { status: BookingStatus; userId: string; serviceId: string; resourceId: string; startTime: Date; endTime: Date },
  tenant: { slug: string; name: string; timezone: string; configJson: unknown },
  now: Date,
): Promise<ManagedBookingDto> {
  const [service, resource, customer] = await Promise.all([
    serviceRepository.findById(booking.serviceId),
    resourceRepository.findById(booking.resourceId),
    userRepository.findById(booking.userId),
  ]);
  const check = checkCustomerCancel(booking.status, booking.startTime, now);
  const landing = readLandingConfig(tenant.configJson);
  const bookable = service?.isActive === true && resource?.isActive === true;
  return {
    tenant: { slug: tenant.slug, name: tenant.name, timezone: tenant.timezone },
    status: booking.status,
    serviceName: service?.name ?? "",
    resourceName: resource?.name ?? "",
    startTime: booking.startTime.toISOString(),
    endTime: booking.endTime.toISOString(),
    cancel: {
      allowed: check.allowed,
      reason: check.allowed ? null : check.reason,
      deadline: check.deadline.toISOString(),
    },
    businessPhone: landing.enabled ? landing.contact.phone : null,
    serviceId: booking.serviceId,
    resourceId: booking.resourceId,
    reschedule: { allowed: check.allowed && bookable },
    whatsappNotices: customer !== null && customer.anonymizedAt === null && hasWhatsAppConsent(customer),
  };
}
