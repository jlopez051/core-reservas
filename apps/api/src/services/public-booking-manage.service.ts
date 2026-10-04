import { BookingStatus } from "@prisma/client";
import { bookingRepository } from "../repositories/booking.repository";
import { tenantRepository } from "../repositories/tenant.repository";
import { serviceRepository } from "../repositories/service.repository";
import { resourceRepository } from "../repositories/resource.repository";
import { userRepository } from "../repositories/user.repository";
import { CustomerCancelNotAllowedError, NotFoundError } from "../errors/domain-error";
import { resolveBookingLinkSecret } from "../config/security-config";
import { verifyBookingLinkToken } from "../utils/booking-link-token";
import { checkCustomerCancel } from "../validation/customer-cancel.rules";
import { resolveBookingContactName } from "../validation/booking-contact-name.rules";
import { readLandingConfig } from "../schemas/landing.schema";
import { notificationService } from "./notification.service";
import type { ManagedBookingDto } from "@core-reservas/types";

export type { ManagedBookingDto } from "@core-reservas/types";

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
  booking: { status: BookingStatus; serviceId: string; resourceId: string; startTime: Date; endTime: Date },
  tenant: { slug: string; name: string; timezone: string; configJson: unknown },
  now: Date,
): Promise<ManagedBookingDto> {
  const [service, resource] = await Promise.all([
    serviceRepository.findById(booking.serviceId),
    resourceRepository.findById(booking.resourceId),
  ]);
  const check = checkCustomerCancel(booking.status, booking.startTime, now);
  const landing = readLandingConfig(tenant.configJson);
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
  };
}
