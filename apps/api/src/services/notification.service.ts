import {
  BookingStatus,
  CommunicationKind,
  CommunicationStatus,
  OperatorRole,
  type Service,
  type Tenant,
  type User,
} from "@prisma/client";
import { resendClient } from "../infrastructure/email/resend-client";
import { composeCustomerEnvelope, composePlatformSender, resolvePlatformName } from "../infrastructure/email/email-identity";
import { renderNewBookingPendingEmail } from "../infrastructure/email/templates/new-booking-pending.template";
import { renderBookingConfirmedEmail } from "../infrastructure/email/templates/booking-confirmed.template";
import { renderBookingCancelledEmail } from "../infrastructure/email/templates/booking-cancelled.template";
import { renderBookingCancelledAfterConfirmedEmail } from "../infrastructure/email/templates/booking-cancelled-after-confirmed.template";
import { renderBookingCancelledByCustomerEmail } from "../infrastructure/email/templates/booking-cancelled-by-customer.template";
import { renderCustomerCancellationReceiptEmail } from "../infrastructure/email/templates/customer-cancellation-receipt.template";
import { renderBookingReminderEmail } from "../infrastructure/email/templates/booking-reminder.template";
import { renderBookingRescheduledEmail } from "../infrastructure/email/templates/booking-rescheduled.template";
import { renderBookingRescheduledByCustomerEmail } from "../infrastructure/email/templates/booking-rescheduled-by-customer.template";
import { customerCancelDeadline } from "../validation/customer-cancel.rules";
import { buildBookingManageUrl } from "../utils/booking-link-url";
import { operatorRepository } from "../repositories/operator.repository";
import { tenantRepository } from "../repositories/tenant.repository";
import { serviceRepository } from "../repositories/service.repository";
import { resourceRepository } from "../repositories/resource.repository";
import { userRepository } from "../repositories/user.repository";
import { communicationRepository } from "../repositories/communication.repository";
import { resolveBookingContactName } from "../validation/booking-contact-name.rules";
import { parseWhatsAppConfig, WhatsAppConfigError, type WhatsAppConfig } from "../config/whatsapp-config";
import { SendQueue } from "../infrastructure/whatsapp/send-queue";
import { sendTemplateMessage } from "../infrastructure/whatsapp/whatsapp-client";
import type { WhatsAppTemplateKey } from "../infrastructure/whatsapp/whatsapp-templates";
import { createWhatsAppNoticeSender, type WhatsAppNoticeSender } from "./whatsapp-notice.service";

/** Base URL of the public booking portal (`apps/web`'s `(public)/[slug]`
 * route, see `apps/web/CLAUDE.md`) used to build the "search another slot"
 * CTA link in the booking-cancelled email (Hito 9, Fase A). Overridable via
 * `PORTAL_BASE_URL` (new env var, see `.env.example`) for a real deployment
 * domain (e.g. `https://core-reservas.com`); defaults to the local Next.js
 * dev server so the link is correct out of the box in this repo's current
 * (dev-only) topology, same "safe local default, override via env for a
 * real deployment" pattern as `DEFAULT_FROM_ADDRESS` (`infrastructure/email/email-identity.ts`). */
const DEFAULT_PORTAL_BASE_URL = "http://localhost:3000";

/** Channel a portal link is sent through; it becomes the link's `utm_source`. */
type LinkSource = "email" | "whatsapp";

/**
 * Anti-ban pacing of the WhatsApp queue (root CLAUDE.md section 3; WhatsApp fase 1, PR 2): per sending number, one
 * message at a time, 1-3 s random pause between two, at most 20 a minute and 500 waiting.
 */
const WHATSAPP_QUEUE_OPTIONS = { minDelayMs: 1_000, maxDelayMs: 3_000, maxPerMinute: 20, maxPending: 500 } as const;

let whatsappNoticeSender: WhatsAppNoticeSender | null = null;

/** Built on first use, so the settings are read once the environment is loaded. Malformed settings turn WhatsApp
 * off (production refuses to start with them, see `server.ts`). */
function whatsappNotices(): WhatsAppNoticeSender {
  if (whatsappNoticeSender === null) {
    let config: WhatsAppConfig | null = null;
    try {
      config = parseWhatsAppConfig(process.env);
    } catch (err) {
      if (!(err instanceof WhatsAppConfigError)) {
        throw err;
      }
      console.error(`[whatsapp] ${err.message} WhatsApp notices are off.`);
    }
    whatsappNoticeSender = createWhatsAppNoticeSender({
      config,
      queue: new SendQueue(WHATSAPP_QUEUE_OPTIONS),
      send: (whatsappConfig, message) => sendTemplateMessage(whatsappConfig, message),
      logCommunication: (entry) => communicationRepository.create(entry),
    });
  }
  return whatsappNoticeSender;
}

/**
 * Fires the WhatsApp version of a customer notice (WhatsApp fase 1, PR 2) next to its email. Not awaited: the send
 * waits its turn in the queue and must never delay the email or the HTTP response; the sender never throws and
 * decides by itself whether the notice applies (token, business setting, consent).
 */
function fireWhatsAppNotice(input: {
  tenant: Tenant;
  customer: User;
  bookingId: string;
  contactName: string | null;
  serviceName: string;
  startTime: Date;
  template: WhatsAppTemplateKey;
  communicationKind: CommunicationKind | null;
  link?: string;
}): void {
  try {
    void whatsappNotices().send({
      tenant: input.tenant,
      customer: input.customer,
      bookingId: input.bookingId,
      template: input.template,
      communicationKind: input.communicationKind,
      data: {
        customerName: resolveBookingContactName({ contactName: input.contactName }, input.customer.name),
        tenantName: input.tenant.name,
        serviceName: input.serviceName,
        startTime: input.startTime,
        timezone: input.tenant.timezone,
        ...(input.link === undefined ? {} : { link: input.link }),
      },
    });
  } catch (err) {
    const reason = err instanceof Error ? err.name : "unknown error";
    console.error(`[whatsapp] could not start notice for tenantId=${input.tenant.id}, bookingId=${input.bookingId}: ${reason}`);
  }
}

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
 * Input for {@link notificationService.sendBookingCancelledAfterConfirmedNotification}
 * (Hito 13, `docs/hitos/13d_noshow_notification.md`, founder-approved scope
 * extension). Same bare-ids shape as {@link BookingStatusUpdateNotificationInput}
 * and for the same reason (`booking.service.ts#updateBookingStatus` has no
 * entities pre-loaded) — deliberately without `newStatus`: this function is
 * ONLY ever called for `CONFIRMED -> CANCELLED`, so there is nothing to
 * branch on.
 */
export interface BookingCancelledAfterConfirmedNotificationInput {
  tenantId: string;
  bookingId: string;
  userId: string;
  /** `Booking.contactName` of the booking being notified (`null` for rows created
   * before the column existed) — the greeting uses `contactName ?? user.name`. */
  contactName: string | null;
  serviceId: string;
  resourceId: string;
  startTime: Date;
}

/** Input for {@link notificationService.sendCustomerCancellationReceipt} (Hito 22a). */
export interface CustomerCancellationReceiptInput {
  tenantId: string;
  bookingId: string;
  userId: string;
  /** `Booking.contactName`; the greeting uses `contactName ?? user.name`. */
  contactName: string | null;
  serviceId: string;
  startTime: Date;
}

/** Input for {@link notificationService.sendBookingReminder} (Hito 26c). */
export interface BookingReminderInput {
  tenantId: string;
  bookingId: string;
  userId: string;
  /** `Booking.contactName`; the greeting uses `contactName ?? user.name`. */
  contactName: string | null;
  serviceId: string;
  resourceId: string;
  startTime: Date;
}

/** Input for {@link notificationService.sendBookingRescheduledNotification} (Hito 26d). */
export interface BookingRescheduledNotificationInput extends BookingReminderInput {
  /** The start time before the move. */
  previousStartTime: Date;
}

/** Input for {@link notificationService.sendBookingRescheduledByCustomerNotification} (Hito 26d). */
export interface BookingRescheduledByCustomerNotificationInput {
  tenant: Tenant;
  service: Service;
  /** `Booking.contactName ?? User.name`, resolved by the caller. */
  customerName: string;
  bookingId: string;
  previousStartTime: Date;
  startTime: Date;
}

/** Input for {@link notificationService.sendBookingCancelledByCustomerNotification} (Hito 22a). */
export interface BookingCancelledByCustomerNotificationInput {
  tenant: Tenant;
  service: Service;
  /** `Booking.contactName ?? User.name`, resolved by the caller. */
  customerName: string;
  bookingId: string;
  startTime: Date;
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
   * Hito 22a: tells every active `TENANT_ADMIN` that a customer cancelled from
   * their booking link. Same recipients, sender and never-throws contract as
   * {@link sendNewBookingPendingNotification}; logs ids only, never PII.
   */
  async sendBookingCancelledByCustomerNotification(input: BookingCancelledByCustomerNotificationInput): Promise<void> {
    try {
      const admins = await operatorRepository.findMany({
        tenantId: input.tenant.id,
        role: OperatorRole.TENANT_ADMIN,
        isActive: true,
      });
      if (admins.length === 0) {
        console.log(
          `[notification] no active TENANT_ADMIN recipient for tenantId=${input.tenant.id}, bookingId=${input.bookingId} — skipping cancelled-by-customer email`,
        );
        return;
      }

      const { subject, html } = renderBookingCancelledByCustomerEmail({
        tenantName: input.tenant.name,
        serviceName: input.service.name,
        customerName: input.customerName,
        startTime: input.startTime,
        timezone: input.tenant.timezone,
        platformName: resolvePlatformName(),
      });

      const { error } = await resendClient.emails.send({
        from: composePlatformSender(),
        to: admins.map((admin) => admin.email),
        subject,
        html,
      });
      if (error) {
        console.error(
          `[notification] Resend rejected cancelled-by-customer email for tenantId=${input.tenant.id}, bookingId=${input.bookingId}: ${error.name} — ${error.message}`,
        );
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : "unknown error";
      console.error(
        `[notification] unexpected failure sending cancelled-by-customer email for tenantId=${input.tenant.id}, bookingId=${input.bookingId}: ${reason}`,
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

      const kind =
        input.newStatus === BookingStatus.CONFIRMED
          ? CommunicationKind.BOOKING_CONFIRMED
          : CommunicationKind.BOOKING_REJECTED;

      fireWhatsAppNotice({
        tenant,
        customer,
        bookingId: input.bookingId,
        contactName: input.contactName,
        serviceName: service.name,
        startTime: input.startTime,
        ...(input.newStatus === BookingStatus.CONFIRMED
          ? { template: "bookingConfirmed", link: buildBookingManageUrl(tenant.slug, input.bookingId, input.startTime) }
          : { template: "bookingRejected", link: buildRejectedRecoveryPortalUrl(tenant.slug, "whatsapp") }),
        communicationKind: kind,
      });

      if (!customer.email) {
        console.log(
          `[notification] no email on file for tenantId=${input.tenantId}, bookingId=${input.bookingId} — skipping status-update email`,
        );
        await logCommunication(input, kind, CommunicationStatus.SKIPPED_NO_EMAIL);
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
              manageUrl: buildBookingManageUrl(tenant.slug, input.bookingId, input.startTime),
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

      const { data, error } = await resendClient.emails.send({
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
        await logCommunication(input, kind, CommunicationStatus.FAILED);
      } else {
        await logCommunication(input, kind, CommunicationStatus.SENT, data?.id);
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : "unknown error";
      console.error(
        `[notification] unexpected failure sending booking-status-update (${input.newStatus}) email for tenantId=${input.tenantId}, bookingId=${input.bookingId}: ${reason}`,
      );
    }
  },

  /**
   * Hito 22a: receipt for the customer who cancelled from their booking link
   * (migration approved by the founder on 2026-10-02). Same contract as
   * {@link sendBookingCancelledAfterConfirmedNotification}: white-label
   * sender, logged in the CRM (`BOOKING_CANCELLED_BY_CUSTOMER`), no email on
   * file = `SKIPPED_NO_EMAIL`, never throws, logs ids only.
   */
  async sendCustomerCancellationReceipt(input: CustomerCancellationReceiptInput): Promise<void> {
    try {
      const [tenant, service, customer] = await Promise.all([
        tenantRepository.findById(input.tenantId),
        serviceRepository.findById(input.serviceId),
        userRepository.findById(input.userId),
      ]);
      if (!tenant || !service || !customer) {
        console.error(
          `[notification] could not load tenant/service/customer for customer-cancellation receipt, tenantId=${input.tenantId}, bookingId=${input.bookingId} — skipping email`,
        );
        return;
      }

      const kind = CommunicationKind.BOOKING_CANCELLED_BY_CUSTOMER;
      fireWhatsAppNotice({
        tenant,
        customer,
        bookingId: input.bookingId,
        contactName: input.contactName,
        serviceName: service.name,
        startTime: input.startTime,
        template: "customerCancellationReceipt",
        communicationKind: kind,
      });
      if (!customer.email) {
        console.log(
          `[notification] no email on file for tenantId=${input.tenantId}, bookingId=${input.bookingId} — skipping customer-cancellation receipt`,
        );
        await logCommunication(input, kind, CommunicationStatus.SKIPPED_NO_EMAIL);
        return;
      }

      const { subject, html } = renderCustomerCancellationReceiptEmail({
        tenantName: tenant.name,
        serviceName: service.name,
        customerName: resolveBookingContactName({ contactName: input.contactName }, customer.name),
        startTime: input.startTime,
        timezone: tenant.timezone,
        portalUrl: buildCustomerCancelledRecoveryPortalUrl(tenant.slug),
      });
      const { from, replyTo } = composeCustomerEnvelope({ tenantName: tenant.name });
      const { data, error } = await resendClient.emails.send({
        from,
        ...(replyTo ? { replyTo } : {}),
        to: [customer.email],
        subject,
        html,
      });

      if (error) {
        console.error(
          `[notification] Resend rejected customer-cancellation receipt for tenantId=${input.tenantId}, bookingId=${input.bookingId}: ${error.name} — ${error.message}`,
        );
        await logCommunication(input, kind, CommunicationStatus.FAILED);
      } else {
        await logCommunication(input, kind, CommunicationStatus.SENT, data?.id);
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : "unknown error";
      console.error(
        `[notification] unexpected failure sending customer-cancellation receipt for tenantId=${input.tenantId}, bookingId=${input.bookingId}: ${reason}`,
      );
    }
  },

  /**
   * Notifies the end `User` of a `Booking` that an `Operator` just moved it
   * `CONFIRMED -> CANCELLED` (Hito 13, `docs/hitos/13d_noshow_notification.md`
   * — `booking.service.ts#updateBookingStatus` only calls this for that one
   * transition, never for `PENDING -> CANCELLED`, which is already covered by
   * {@link sendBookingStatusUpdateNotification}). Same best-effort, single
   * attempt, NEVER throws contract as every other function in this module,
   * for the same reason: a slow/failing email provider must never affect the
   * `PATCH /api/bookings/:id` response this is triggered from.
   *
   * Scope note (founder-approved 2026-09-28): before this, a business
   * cancelling an already-`CONFIRMED` booking left the customer believing
   * "Confirmado" was still true — a real no-show risk. This function closes
   * that gap; it does NOT change `PENDING -> CANCELLED` behavior at all.
   *
   * No `User.email` on file is not an error — same "no recipient, log and
   * continue" pattern as {@link sendBookingStatusUpdateNotification}, logged
   * without PII and the call returns normally. A missing
   * `Tenant`/`Service`/`Resource`/`User` (should never happen for a real
   * `Booking`) is treated the same way: log identifiers only, skip, never
   * throw.
   */
  async sendBookingCancelledAfterConfirmedNotification(
    input: BookingCancelledAfterConfirmedNotificationInput,
  ): Promise<void> {
    try {
      const [tenant, service, customer] = await Promise.all([
        tenantRepository.findById(input.tenantId),
        serviceRepository.findById(input.serviceId),
        userRepository.findById(input.userId),
      ]);

      if (!tenant || !service || !customer) {
        console.error(
          `[notification] could not load tenant/service/customer for confirmed-cancellation email, tenantId=${input.tenantId}, bookingId=${input.bookingId} — skipping email`,
        );
        return;
      }

      const bookingName = resolveBookingContactName({ contactName: input.contactName }, customer.name);

      const kind = CommunicationKind.BOOKING_CANCELLED_AFTER_CONFIRMED;
      fireWhatsAppNotice({
        tenant,
        customer,
        bookingId: input.bookingId,
        contactName: input.contactName,
        serviceName: service.name,
        startTime: input.startTime,
        template: "bookingCancelled",
        link: buildConfirmedCancelledRecoveryPortalUrl(tenant.slug, "whatsapp"),
        communicationKind: kind,
      });

      if (!customer.email) {
        console.log(
          `[notification] no email on file for tenantId=${input.tenantId}, bookingId=${input.bookingId} — skipping confirmed-cancellation email`,
        );
        await logCommunication(input, kind, CommunicationStatus.SKIPPED_NO_EMAIL);
        return;
      }

      const { subject, html } = renderBookingCancelledAfterConfirmedEmail({
        tenantName: tenant.name,
        serviceName: service.name,
        customerName: bookingName,
        startTime: input.startTime,
        timezone: tenant.timezone,
        portalUrl: buildConfirmedCancelledRecoveryPortalUrl(tenant.slug),
      });

      // Same white-label sender as every other customer-facing email — see
      // `sendBookingStatusUpdateNotification` above for the full rationale.
      const { from, replyTo } = composeCustomerEnvelope({ tenantName: tenant.name });

      const { data, error } = await resendClient.emails.send({
        from,
        ...(replyTo ? { replyTo } : {}),
        to: [customer.email],
        subject,
        html,
      });

      if (error) {
        console.error(
          `[notification] Resend rejected confirmed-cancellation email for tenantId=${input.tenantId}, bookingId=${input.bookingId}: ${error.name} — ${error.message}`,
        );
        await logCommunication(input, kind, CommunicationStatus.FAILED);
      } else {
        await logCommunication(input, kind, CommunicationStatus.SENT, data?.id);
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : "unknown error";
      console.error(
        `[notification] unexpected failure sending confirmed-cancellation email for tenantId=${input.tenantId}, bookingId=${input.bookingId}: ${reason}`,
      );
    }
  },

  /**
   * Hito 26d: tells the customer that the business moved their `CONFIRMED`
   * booking, with the new link (its token depends on the start time). White-
   * label sender like the other customer emails. Not logged in the CRM: there
   * is no `CommunicationKind` for it (adding one needs a migration). No email
   * on file is not an error. Never throws; logs ids only.
   */
  async sendBookingRescheduledNotification(input: BookingRescheduledNotificationInput): Promise<void> {
    try {
      const [tenant, service, resource, customer] = await Promise.all([
        tenantRepository.findById(input.tenantId),
        serviceRepository.findById(input.serviceId),
        resourceRepository.findById(input.resourceId),
        userRepository.findById(input.userId),
      ]);
      if (!tenant || !service || !resource || !customer) {
        console.error(
          `[notification] could not load tenant/service/resource/customer for rescheduled email, tenantId=${input.tenantId}, bookingId=${input.bookingId} — skipping email`,
        );
        return;
      }
      fireWhatsAppNotice({
        tenant,
        customer,
        bookingId: input.bookingId,
        contactName: input.contactName,
        serviceName: service.name,
        startTime: input.startTime,
        template: "bookingRescheduled",
        link: buildBookingManageUrl(tenant.slug, input.bookingId, input.startTime),
        communicationKind: null,
      });
      if (!customer.email || customer.anonymizedAt) {
        console.log(`[notification] no customer email for tenantId=${input.tenantId}, bookingId=${input.bookingId} — skipping rescheduled email`);
        return;
      }

      const activeResources = await resourceRepository.findMany({ tenantId: tenant.id });
      const { subject, html } = renderBookingRescheduledEmail({
        tenantName: tenant.name,
        serviceName: service.name,
        customerName: resolveBookingContactName({ contactName: input.contactName }, customer.name),
        previousStartTime: input.previousStartTime,
        startTime: input.startTime,
        timezone: tenant.timezone,
        resourceName: activeResources.length > 1 ? resource.name : undefined,
        manageUrl: buildBookingManageUrl(tenant.slug, input.bookingId, input.startTime),
      });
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
          `[notification] Resend rejected rescheduled email for tenantId=${input.tenantId}, bookingId=${input.bookingId}: ${error.name} — ${error.message}`,
        );
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : "unknown error";
      console.error(
        `[notification] unexpected failure sending rescheduled email for tenantId=${input.tenantId}, bookingId=${input.bookingId}: ${reason}`,
      );
    }
  },

  /**
   * Hito 26d: tells every active `TENANT_ADMIN` that a customer moved their
   * booking from the link (it is `PENDING` again). Same recipients, sender
   * and never-throws contract as {@link sendBookingCancelledByCustomerNotification}.
   */
  async sendBookingRescheduledByCustomerNotification(input: BookingRescheduledByCustomerNotificationInput): Promise<void> {
    try {
      const admins = await operatorRepository.findMany({
        tenantId: input.tenant.id,
        role: OperatorRole.TENANT_ADMIN,
        isActive: true,
      });
      if (admins.length === 0) {
        console.log(
          `[notification] no active TENANT_ADMIN recipient for tenantId=${input.tenant.id}, bookingId=${input.bookingId} — skipping rescheduled-by-customer email`,
        );
        return;
      }

      const { subject, html } = renderBookingRescheduledByCustomerEmail({
        tenantName: input.tenant.name,
        serviceName: input.service.name,
        customerName: input.customerName,
        previousStartTime: input.previousStartTime,
        startTime: input.startTime,
        timezone: input.tenant.timezone,
        platformName: resolvePlatformName(),
      });
      const { error } = await resendClient.emails.send({
        from: composePlatformSender(),
        to: admins.map((admin) => admin.email),
        subject,
        html,
      });
      if (error) {
        console.error(
          `[notification] Resend rejected rescheduled-by-customer email for tenantId=${input.tenant.id}, bookingId=${input.bookingId}: ${error.name} — ${error.message}`,
        );
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : "unknown error";
      console.error(
        `[notification] unexpected failure sending rescheduled-by-customer email for tenantId=${input.tenant.id}, bookingId=${input.bookingId}: ${reason}`,
      );
    }
  },

  /**
   * Hito 26c: day-before reminder to the customer of a `CONFIRMED` booking,
   * called by `services/booking-reminder.service.ts` after it has claimed the
   * booking (`reminderSentAt`). Same contract as the other customer emails:
   * white-label sender, logged in the CRM (`BOOKING_REMINDER`), no email on
   * file = `SKIPPED_NO_EMAIL`, never throws, logs ids only.
   *
   * @returns What happened, so the job can count it.
   */
  async sendBookingReminder(input: BookingReminderInput): Promise<"SENT" | "FAILED" | "SKIPPED"> {
    try {
      const [tenant, service, resource, customer] = await Promise.all([
        tenantRepository.findById(input.tenantId),
        serviceRepository.findById(input.serviceId),
        resourceRepository.findById(input.resourceId),
        userRepository.findById(input.userId),
      ]);
      if (!tenant || !service || !resource || !customer) {
        console.error(
          `[notification] could not load tenant/service/resource/customer for reminder, tenantId=${input.tenantId}, bookingId=${input.bookingId} — skipping email`,
        );
        return "SKIPPED";
      }

      const kind = CommunicationKind.BOOKING_REMINDER;
      fireWhatsAppNotice({
        tenant,
        customer,
        bookingId: input.bookingId,
        contactName: input.contactName,
        serviceName: service.name,
        startTime: input.startTime,
        template: "bookingReminder",
        link: buildBookingManageUrl(tenant.slug, input.bookingId, input.startTime),
        communicationKind: kind,
      });
      if (!customer.email || customer.anonymizedAt) {
        await logCommunication(input, kind, CommunicationStatus.SKIPPED_NO_EMAIL);
        return "SKIPPED";
      }

      const activeResources = await resourceRepository.findMany({ tenantId: tenant.id });
      const { subject, html } = renderBookingReminderEmail({
        tenantName: tenant.name,
        serviceName: service.name,
        customerName: resolveBookingContactName({ contactName: input.contactName }, customer.name),
        startTime: input.startTime,
        timezone: tenant.timezone,
        resourceName: activeResources.length > 1 ? resource.name : undefined,
        manageUrl: buildBookingManageUrl(tenant.slug, input.bookingId, input.startTime),
        cancelDeadline: customerCancelDeadline(input.startTime),
      });
      const { from, replyTo } = composeCustomerEnvelope({ tenantName: tenant.name });
      const { data, error } = await resendClient.emails.send({
        from,
        ...(replyTo ? { replyTo } : {}),
        to: [customer.email],
        subject,
        html,
      });

      if (error) {
        console.error(
          `[notification] Resend rejected reminder for tenantId=${input.tenantId}, bookingId=${input.bookingId}: ${error.name} — ${error.message}`,
        );
        await logCommunication(input, kind, CommunicationStatus.FAILED);
        return "FAILED";
      }
      await logCommunication(input, kind, CommunicationStatus.SENT, data?.id);
      return "SENT";
    } catch (err) {
      const reason = err instanceof Error ? err.message : "unknown error";
      console.error(
        `[notification] unexpected failure sending reminder for tenantId=${input.tenantId}, bookingId=${input.bookingId}: ${reason}`,
      );
      return "FAILED";
    }
  },
};

/**
 * Records one customer-facing email attempt in the CRM's communication log
 * (Hito 20f, A2). Never throws: losing a log row must not turn a sent email
 * into a reported failure. Logs ids only, never PII.
 */
async function logCommunication(
  input: { tenantId: string; userId: string; bookingId: string },
  kind: CommunicationKind,
  status: CommunicationStatus,
  providerMessageId?: string,
): Promise<void> {
  try {
    await communicationRepository.create({
      tenantId: input.tenantId,
      userId: input.userId,
      bookingId: input.bookingId,
      kind,
      status,
      providerMessageId: providerMessageId ?? null,
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : "unknown error";
    console.error(
      `[notification] could not record communication for tenantId=${input.tenantId}, bookingId=${input.bookingId}: ${reason}`,
    );
  }
}

/** Builds the "search another slot" CTA link for the booking-cancelled
 * email — the public booking funnel (`apps/web`'s
 * `(public)/[slug]/reservar` since Hito 20d: the funnel itself, never the
 * tenant's landing — this customer already wants another slot), with the fixed UTM params
 * `docs/hitos/09b_blueprint_marketing.md` section 4's "Notes for
 * Developers" specifies, so the recovery-rate metric defined in that
 * document's section 6 is measurable without any extra instrumentation. */
function buildRejectedRecoveryPortalUrl(tenantSlug: string, source: LinkSource = "email"): string {
  const base = process.env.PORTAL_BASE_URL ?? DEFAULT_PORTAL_BASE_URL;
  return `${base}/${tenantSlug}/reservar?utm_source=${source}&utm_medium=transactional&utm_campaign=booking_rejected_recovery`;
}

/** Hito 22a: portal link of the customer's own cancellation receipt, with its own `utm_campaign`. */
function buildCustomerCancelledRecoveryPortalUrl(tenantSlug: string): string {
  const base = process.env.PORTAL_BASE_URL ?? DEFAULT_PORTAL_BASE_URL;
  return `${base}/${tenantSlug}/reservar?utm_source=email&utm_medium=transactional&utm_campaign=booking_customer_cancelled`;
}

/** Builds the "search another slot" CTA link for the confirmed-cancellation
 * email (Hito 13). Same portal route/mechanism as
 * {@link buildRejectedRecoveryPortalUrl}, but a DISTINCT `utm_campaign` —
 * this recovery flow starts from a different customer situation (a
 * cancelled ALREADY-CONFIRMED booking, not a never-accepted request) and
 * should stay measurable separately if a future metric needs to compare
 * them. No Marketing-approved campaign name exists for this yet; kept in
 * the same naming shape as the existing one. */
function buildConfirmedCancelledRecoveryPortalUrl(tenantSlug: string, source: LinkSource = "email"): string {
  const base = process.env.PORTAL_BASE_URL ?? DEFAULT_PORTAL_BASE_URL;
  return `${base}/${tenantSlug}/reservar?utm_source=${source}&utm_medium=transactional&utm_campaign=booking_confirmed_cancelled_recovery`;
}
