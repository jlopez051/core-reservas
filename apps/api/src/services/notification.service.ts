import { OperatorRole, type Service, type Tenant, type User } from "@prisma/client";
import { resendClient } from "../infrastructure/email/resend-client";
import { renderNewBookingPendingEmail } from "../infrastructure/email/templates/new-booking-pending.template";
import { operatorRepository } from "../repositories/operator.repository";

/** Shared sandbox sender Resend provisions for every account (works without
 * a verified domain) — used unless `RESEND_FROM_EMAIL` overrides it, see
 * `.env.example`. */
const DEFAULT_FROM_EMAIL = "Core Reservas <onboarding@resend.dev>";

export interface NewBookingPendingNotificationInput {
  tenant: Tenant;
  service: Service;
  customer: User;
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
        customerName: input.customer.name,
        startTime: input.startTime,
        timezone: input.tenant.timezone,
      });

      const { error } = await resendClient.emails.send({
        from: process.env.RESEND_FROM_EMAIL ?? DEFAULT_FROM_EMAIL,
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
};
