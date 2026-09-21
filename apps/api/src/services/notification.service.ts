import { BookingStatus, OperatorRole, type Service, type Tenant } from "@prisma/client";
import { resendClient } from "../infrastructure/email/resend-client";
import { composeCustomerEnvelope, composePlatformSender, resolvePlatformName } from "../infrastructure/email/email-identity";
import { renderNewBookingPendingEmail } from "../infrastructure/email/templates/new-booking-pending.template";
import { renderBookingConfirmedEmail } from "../infrastructure/email/templates/booking-confirmed.template";
import { renderBookingCancelledEmail } from "../infrastructure/email/templates/booking-cancelled.template";
import { operatorRepository } from "../repositories/operator.repository";
import { tenantRepository } from "../repositories/tenant.repository";
import { serviceRepository } from "../repositories/service.repository";
import { resourceRepository } from "../repositories/resource.repository";
import { userRepository } from "../repositories/user.repository";
import { resolveBookingContactName } from "../validation/booking-contact-name.rules";

/** Base URL of the public booking portal (`apps/web`'s `(public)/[slug]`
 * route, see `apps/web/CLAUDE.md`) used to build the "search another slot"
 * CTA link in the booking-cancelled email (Hito 9, Fase A). Overridable via
 * `PORTAL_BASE_URL` (new env var, see `.env.example`) for a real deployment
 * domain (e.g. `https://core-reservas.com`); defaults to the local Next.js
 * dev server so the link is correct out of the box in this repo's current
 * (dev-only) topology, same "safe local default, override via env for a
 * real deployment" pattern as `DEFAULT_FROM_ADDRESS` (`infrastructure/email/email-identity.ts`). */
const DEFAULT_PORTAL_BASE_URL = "http://localhost:3000";

export interface NewBookingPendingNotificationInput {
  tenant: Tenant;
  service: Service;
  /** Name of THIS booking (`Booking.contactName ?? User.name`, resolved by the
   * caller) — never `User.name` directly, which may belong to an earlier booking
   * made with the same phone number (Hito 9 fix, `09g`). */
  customerName: string;
  bookingId: string;
  startTime: Date;
}

/**
 * Input for {@link notificationService.sendBookingStatusUpdateNotification}
 * (Hito 9, Fase A). Deliberately bare ids (not pre-fetched entities, unlike
 * {@link NewBookingPendingNotificationInput}) — see the doc comment on
 * `booking.service.ts#updateBookingStatus` for why: that caller has none of
 * these entities loaded already, so fetching them belongs in here, inside
 * the same try/catch that already guarantees this module never throws or
 * delays its caller.
 */
export interface BookingStatusUpdateNotificationInput {
  tenantId: string;
  bookingId: string;
  userId: string;
  /** `Booking.contactName` of the booking being notified (`null` for rows created
   * before the column existed) — the greeting uses `contactName ?? user.name`. */
  contactName: string | null;
  serviceId: string;
  resourceId: string;
  startTime: Date;
  /** The transition's destination status. Only `CONFIRMED`/`CANCELLED` are
   * ever passed — `booking.service.ts` only calls this function for the
   * founder-approved `PENDING -> CONFIRMED` / `PENDING -> CANCELLED`
   * transitions (2026-09-18 approval, point 3). */
  newStatus: Extract<BookingStatus, "CONFIRMED" | "CANCELLED">;
}

/**
 * Email notifications (Hito 8, Fase 4). This module owns the *business*
 * decision of who gets notified and with what content; the actual send
 * transport lives in `infrastructure/email/resend-client.ts`, and the HTML
 * lives in `infrastructure/email/templates/`, same separation as
 * `services/<entity>.service.ts` -> `repositories/<entity>.repository.ts`
 * for Prisma.
 *
 * Provider/scope decision: `docs/hitos/cto-memo-hito8-fase4-email-provider.md`.
 * Founder approvals (2026-09-18): Resend as the provider/dependency, and
 * "all active TENANT_ADMIN operators of the booking's tenant" as the
 * recipient set (no `Tenant.contactEmail` field, no schema change).
 */
export const notificationService = {
  /**
   * Notifies every active `TENANT_ADMIN` `Operator` of `input.tenant` that
   * a new `Booking` is `PENDING`. Best-effort, single attempt, NEVER
   * throws — see the class-level doc comment on
   * `services/public-booking.service.ts#createPublicBooking` for why: a
   * slow/failing email provider must never delay or fail the public
   * booking HTTP response. Every failure mode below is caught internally
   * and logged without PII (root CLAUDE.md, section 4) — no phone number,
   * no full customer name, no `RESEND_API_KEY`.
   *
   * No recipients (no active `TENANT_ADMIN` for this tenant) is not an
   * error: it's logged and the call returns normally.
   */
  async sendNewBookingPendingNotification(input: NewBookingPendingNotificationInput): Promise<void> {
    try {
      const admins = await operatorRepository.findMany({
        tenantId: input.tenant.id,
        role: OperatorRole.TENANT_ADMIN,
        isActive: true,
      });

      if (admins.length === 0) {
        console.log(
          `[notification] no active TENANT_ADMIN recipient for tenantId=${input.tenant.id}, bookingId=${input.bookingId} — skipping email`,
        );
        return;
      }

      const { subject, html } = renderNewBookingPendingEmail({
        tenantName: input.tenant.name,
        serviceName: input.service.name,
        customerName: input.customerName,
        startTime: input.startTime,
        timezone: input.tenant.timezone,
        platformName: resolvePlatformName(),
      });

      // Operator email: platform brand (the Operator knows the platform).
      const { error } = await resendClient.emails.send({
        from: composePlatformSender(),
        to: admins.map((admin) => admin.email),
        subject,
        html,
      });

      if (error) {
        console.error(
          `[notification] Resend rejected new-booking-pending email for tenantId=${input.tenant.id}, bookingId=${input.bookingId}: ${error.name} — ${error.message}`,
        );
      }
    } catch (err) {
      // Catch-all: network failure, Resend SDK throwing instead of
      // returning `{error}`, a bad env var, etc. — never rethrown, see
      // class-level doc comment.
      const reason = err instanceof Error ? err.message : "unknown error";
      console.error(
        `[notification] unexpected failure sending new-booking-pending email for tenantId=${input.tenant.id}, bookingId=${input.bookingId}: ${reason}`,
      );
    }
  },

  /**
   * Notifies the end `User` of a `Booking` that an `Operator` just moved it
   * `PENDING -> CONFIRMED` or `PENDING -> CANCELLED` (Hito 9, Fase A —
   * `booking.service.ts#updateBookingStatus` only calls this for those two
   * transitions, never for `CONFIRMED -> CANCELLED`/`CONFIRMED ->
   * COMPLETED`). Best-effort, single attempt, NEVER throws — identical
   * contract to {@link sendNewBookingPendingNotification} above, and for
   * the same reason: a slow/failing email provider must never affect the
   * `PATCH /api/bookings/:id` response this is triggered from.
   *
   * No `User.email` on file is not an error — same "no recipient, log and
   * continue" pattern Fase 4 already established for "0 active
   * TENANT_ADMIN operators" — logged without PII and the call returns
   * normally. Loading a missing `Tenant`/`Service`/`Resource`/`User` (should
   * never happen for a real `Booking`, but this function never assumes) is
   * treated the same way: log identifiers only, skip, never throw.
   */
  async sendBookingStatusUpdateNotification(input: BookingStatusUpdateNotificationInput): Promise<void> {
    try {
      const [tenant, service, resource, customer] = await Promise.all([
        tenantRepository.findById(input.tenantId),
        serviceRepository.findById(input.serviceId),
        resourceRepository.findById(input.resourceId),
        userRepository.findById(input.userId),
      ]);

      if (!tenant || !service || !resource || !customer) {
        console.error(
          `[notification] could not load tenant/service/resource/customer for status-update email, tenantId=${input.tenantId}, bookingId=${input.bookingId} — skipping email`,
        );
        return;
      }

      const bookingName = resolveBookingContactName({ contactName: input.contactName }, customer.name);

      if (!customer.email) {
        console.log(
          `[notification] no email on file for tenantId=${input.tenantId}, bookingId=${input.bookingId} — skipping status-update email`,
        );
        return;
      }

      // Marketing blueprint 09b, section 2 notes: the "Con" row only
      // renders when the tenant has more than one ACTIVE resource — with a
      // single resource, naming it adds no information. `findMany` without
      // `includeInactive` already filters to `isActive: true`.
      const activeResources = await resourceRepository.findMany({ tenantId: tenant.id });
      const resourceName = activeResources.length > 1 ? resource.name : undefined;

      const { subject, html } =
        input.newStatus === BookingStatus.CONFIRMED
          ? renderBookingConfirmedEmail({
              tenantName: tenant.name,
              serviceName: service.name,
              customerName: bookingName,
              startTime: input.startTime,
              timezone: tenant.timezone,
              resourceName,
            })
          : renderBookingCancelledEmail({
              tenantName: tenant.name,
              serviceName: service.name,
              customerName: bookingName,
              startTime: input.startTime,
              timezone: tenant.timezone,
              portalUrl: buildRejectedRecoveryPortalUrl(tenant.slug),
            });

      // White-label sender (Hito 12, M3 / B2): visible name = tenant, address =
      // the platform's verified one. `Tenant` has no contact-email column
      // (no schema change was approved for it, see the class-level doc), so
      // there is NO `replyTo` yet — `composeCustomerEnvelope({ replyTo })`
      // already accepts and validates one the day the data model has it.
      const { from, replyTo } = composeCustomerEnvelope({ tenantName: tenant.name });

      const { error } = await resendClient.emails.send({
        from,
        ...(replyTo ? { replyTo } : {}),
        to: [customer.email],
        subject,
        html,
      });

      if (error) {
        console.error(
          `[notification] Resend rejected booking-status-update (${input.newStatus}) email for tenantId=${input.tenantId}, bookingId=${input.bookingId}: ${error.name} — ${error.message}`,
        );
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : "unknown error";
      console.error(
        `[notification] unexpected failure sending booking-status-update (${input.newStatus}) email for tenantId=${input.tenantId}, bookingId=${input.bookingId}: ${reason}`,
      );
    }
  },
};

/** Builds the "search another slot" CTA link for the booking-cancelled
 * email — the same public portal `slug` route (`apps/web`'s
 * `(public)/[slug]`), with the fixed UTM params
 * `docs/hitos/09b_blueprint_marketing.md` section 4's "Notes for
 * Developers" specifies, so the recovery-rate metric defined in that
 * document's section 6 is measurable without any extra instrumentation. */
function buildRejectedRecoveryPortalUrl(tenantSlug: string): string {
  const base = process.env.PORTAL_BASE_URL ?? DEFAULT_PORTAL_BASE_URL;
  return `${base}/${tenantSlug}?utm_source=email&utm_medium=transactional&utm_campaign=booking_rejected_recovery`;
}
