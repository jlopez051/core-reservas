/**
 * HTML template for the "new booking pending" notification email (Hito 8,
 * Fase 4) — sent to a `Tenant`'s active `TENANT_ADMIN` operators when a
 * public `Booking` is created via `POST /api/public/tenants/:slug/bookings`.
 *
 * Deliberately generic/un-themed (root CLAUDE.md section 2's "no
 * hardcoded styles, personalize via Tenant config" applies to the
 * customer-facing product surfaces; the CTO memo for this phase explicitly
 * scopes THIS email out of per-Tenant branding/colors — a single clean,
 * professional design for every tenant, matching the founder's Fase 4
 * approval). Table-based layout + inline styles only: the safe subset that
 * renders consistently across email clients (Gmail, Outlook, Apple Mail),
 * none of which reliably support external/`<style>` CSS.
 *
 * `formatBookingStartTime`/`escapeHtml` moved to `../format-email.ts` in
 * Hito 9, Fase A (shared by the two new status-update templates added in
 * that hito) — behavior unchanged, pure extraction.
 */

import { escapeHtml, formatBookingStartTime, toSingleLineText } from "../format-email";

/** The exact three variables the founder asked to see in the email body
 * (2026-09-18 approval, point 3), plus the tenant/timezone context needed
 * to compute them safely. */
export interface NewBookingPendingEmailData {
  /** `Tenant.name` — shown in the header so an admin with access to more
   * than one tenant's inbox can tell them apart at a glance. Not a themed/
   * branded element (no logo, no `Tenant.primaryColor`/`secondaryColor`),
   * see class-level doc comment. */
  tenantName: string;
  /** `Service.name`. */
  serviceName: string;
  /** `User.name` (the end customer who requested the booking). */
  customerName: string;
  /** `Booking.startTime`, rendered in `tenant.timezone` — see
   * {@link formatBookingStartTime}. */
  startTime: Date;
  /** `Tenant.timezone` (IANA name, e.g. `"Europe/Madrid"`); used to format the time, never shown. */
  timezone: string;
  /** The platform's name for header/footer (`email-identity.ts#resolvePlatformName`,
   * override `PLATFORM_NAME`). This email goes to the `Operator`, who knows the
   * platform, so it keeps the platform brand (Hito 12, M3). */
  platformName: string;
}

export interface RenderedEmail {
  subject: string;
  html: string;
}

/**
 * Renders the subject + HTML body for the new-booking-pending notification.
 *
 * @param data - see {@link NewBookingPendingEmailData}.
 * @returns `subject` (plain text) and `html` (full HTML document, ready to
 * pass as `resend.emails.send({ html, ... })`).
 */
export function renderNewBookingPendingEmail(data: NewBookingPendingEmailData): RenderedEmail {
  const formattedStartTime = escapeHtml(formatBookingStartTime(data.startTime, data.timezone));
  const platformName = escapeHtml(data.platformName);
  const serviceName = escapeHtml(data.serviceName);
  const customerName = escapeHtml(data.customerName);
  const tenantName = escapeHtml(data.tenantName);

  const subject = `Nueva solicitud de reserva pendiente — ${toSingleLineText(data.serviceName)}`;

  const html = `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0; padding:0; background-color:#f4f5f7; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f5f7; padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px; background-color:#ffffff; border-radius:8px; overflow:hidden; border:1px solid #e5e7eb;">
            <tr>
              <td style="background-color:#111827; padding:20px 32px;">
                <span style="color:#ffffff; font-size:16px; font-weight:600; letter-spacing:0.2px;">${platformName}</span>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <p style="margin:0 0 4px 0; color:#6b7280; font-size:13px; text-transform:uppercase; letter-spacing:0.5px;">${tenantName}</p>
                <h1 style="margin:0 0 16px 0; color:#111827; font-size:20px; font-weight:700;">Nueva solicitud de reserva pendiente</h1>
                <p style="margin:0 0 24px 0; color:#374151; font-size:14px; line-height:1.6;">
                  Un cliente ha solicitado una reserva a través de tu portal público. Queda en estado
                  <strong>pendiente</strong> hasta que la confirmes o la canceles desde tu panel.
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb; border-radius:6px; overflow:hidden;">
                  <tr>
                    <td style="padding:14px 16px; background-color:#f9fafb; border-bottom:1px solid #e5e7eb; color:#6b7280; font-size:12px; text-transform:uppercase; letter-spacing:0.4px; width:110px;">Servicio</td>
                    <td style="padding:14px 16px; background-color:#f9fafb; border-bottom:1px solid #e5e7eb; color:#111827; font-size:14px; font-weight:600;">${serviceName}</td>
                  </tr>
                  <tr>
                    <td style="padding:14px 16px; border-bottom:1px solid #e5e7eb; color:#6b7280; font-size:12px; text-transform:uppercase; letter-spacing:0.4px;">Hora</td>
                    <td style="padding:14px 16px; border-bottom:1px solid #e5e7eb; color:#111827; font-size:14px; font-weight:600;">${formattedStartTime}</td>
                  </tr>
                  <tr>
                    <td style="padding:14px 16px; color:#6b7280; font-size:12px; text-transform:uppercase; letter-spacing:0.4px;">Cliente</td>
                    <td style="padding:14px 16px; color:#111827; font-size:14px; font-weight:600;">${customerName}</td>
                  </tr>
                </table>
                <p style="margin:24px 0 0 0; color:#9ca3af; font-size:12px; line-height:1.6;">
                  Este es un aviso automático de ${platformName}. No respondas a este email.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, html };
}
