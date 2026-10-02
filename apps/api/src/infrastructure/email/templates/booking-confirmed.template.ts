/**
 * HTML template for the "booking confirmed" notification email (Hito 9,
 * Fase A) — sent to the end `User` when an `Operator` applies
 * `PATCH /api/bookings/:id { status: 'CONFIRMED' }` on a `PENDING` booking.
 * Hito 12 (M3 / B2, `docs/hitos/11b_pulido_marketing.md`): WHITE-LABEL — the
 * header and the footer carry `tenant.name`, never the platform's name (the
 * end customer knows the business, not "Core Reservas"); the small
 * uppercase tenant label above the H1 was dropped because the header now
 * says the same thing. The date shows no IANA zone id (`formatBookingStartTime`).
 * Same pattern as `new-booking-pending.template.ts` (Hito 8, Fase 4):
 * table-based layout + inline styles only (the safe subset that renders
 * consistently across Gmail/Outlook/Apple Mail), deliberately un-themed
 * (no `Tenant.primaryColor`/logo) for the same "single clean design for
 * every tenant" reason Fase 4 chose for the Operator email — the
 * marketing blueprint (`docs/hitos/09b_blueprint_marketing.md`, section 5)
 * lists a `tenant.primaryColor` accent as an optional Design suggestion,
 * not a copy requirement; kept out of this Fase A backend pass, same as
 * `new-booking-pending.template.ts`'s own documented scope decision.
 *
 * Copy is the EXACT text from `docs/hitos/09b_blueprint_marketing.md`,
 * section 2 (subject/preheader/body) — not paraphrased — except the platform
 * name in header/footer (now the tenant's, see above).
 */

import { escapeHtml, formatBookingStartTime, toSingleLineText } from "../format-email";

export interface BookingConfirmedEmailData {
  /** `Tenant.name`. */
  tenantName: string;
  /** `Service.name`. */
  serviceName: string;
  /** `User.name` (the end customer whose booking was confirmed). */
  customerName: string;
  /** `Booking.startTime`, rendered in `tenant.timezone`. */
  startTime: Date;
  /** `Tenant.timezone` (IANA name, e.g. `"Europe/Madrid"`); used to format the time, never shown. */
  timezone: string;
  /**
   * `Resource.name` — renders the "Con" row ONLY when present. Marketing
   * blueprint 09b section 2 notes: shown only when the tenant has more
   * than one active `Resource` (`resources.length > 1`); the caller
   * (`notification.service.ts`) decides whether to pass it, this template
   * only decides whether to render the row.
   */
  resourceName?: string;
  /** Hito 22a: absolute link to view or cancel the booking. Renders the "gestionar" paragraph only when present. */
  manageUrl?: string;
}

export interface RenderedEmail {
  subject: string;
  html: string;
}

/**
 * Renders the subject + HTML body for the booking-confirmed notification.
 *
 * @param data - see {@link BookingConfirmedEmailData}.
 * @returns `subject` (plain text) and `html` (full HTML document, ready to
 * pass as `resend.emails.send({ html, ... })`).
 */
export function renderBookingConfirmedEmail(data: BookingConfirmedEmailData): RenderedEmail {
  const formattedStartTime = escapeHtml(formatBookingStartTime(data.startTime, data.timezone));
  const serviceName = escapeHtml(data.serviceName);
  const customerName = escapeHtml(data.customerName);
  const tenantName = escapeHtml(data.tenantName);
  const resourceName = data.resourceName !== undefined ? escapeHtml(data.resourceName) : undefined;

  const manageParagraph =
    data.manageUrl !== undefined
      ? `<p style="margin:16px 0 0 0; color:#374151; font-size:14px; line-height:1.6;">
                  ¿No puedes venir? <a href="${escapeHtml(data.manageUrl)}" style="color:#111827; font-weight:600;">Consulta o cancela tu reserva</a>.
                </p>`
      : "";

  const plainTenantName = toSingleLineText(data.tenantName);
  const subject = `Confirmado: tu reserva en ${plainTenantName}`;
  const preheader = `Tu reserva en ${plainTenantName} ya está confirmada. Aquí tienes los detalles.`;

  const resourceRow =
    resourceName !== undefined
      ? `<tr>
                    <td style="padding:14px 16px; border-bottom:1px solid #e5e7eb; color:#6b7280; font-size:12px; text-transform:uppercase; letter-spacing:0.4px;">Con</td>
                    <td style="padding:14px 16px; border-bottom:1px solid #e5e7eb; color:#111827; font-size:14px; font-weight:600;">${resourceName}</td>
                  </tr>`
      : "";

  const html = `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0; padding:0; background-color:#f4f5f7; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <div style="display:none; max-height:0; overflow:hidden; opacity:0;">${escapeHtml(preheader)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f5f7; padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px; background-color:#ffffff; border-radius:8px; overflow:hidden; border:1px solid #e5e7eb;">
            <tr>
              <td style="background-color:#111827; padding:20px 32px;">
                <span style="color:#ffffff; font-size:16px; font-weight:600; letter-spacing:0.2px;">${tenantName}</span>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 16px 0; color:#111827; font-size:20px; font-weight:700;">Confirmado: tu reserva en ${tenantName}</h1>
                <p style="margin:0 0 24px 0; color:#374151; font-size:14px; line-height:1.6;">
                  Hola ${customerName},<br /><br />
                  Tu reserva en ${tenantName} está confirmada.
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb; border-radius:6px; overflow:hidden;">
                  <tr>
                    <td style="padding:14px 16px; background-color:#f9fafb; border-bottom:1px solid #e5e7eb; color:#6b7280; font-size:12px; text-transform:uppercase; letter-spacing:0.4px; width:110px;">Servicio</td>
                    <td style="padding:14px 16px; background-color:#f9fafb; border-bottom:1px solid #e5e7eb; color:#111827; font-size:14px; font-weight:600;">${serviceName}</td>
                  </tr>
                  <tr>
                    <td style="padding:14px 16px; ${resourceRow === "" ? "" : "border-bottom:1px solid #e5e7eb; "}color:#6b7280; font-size:12px; text-transform:uppercase; letter-spacing:0.4px;">Hora</td>
                    <td style="padding:14px 16px; ${resourceRow === "" ? "" : "border-bottom:1px solid #e5e7eb; "}color:#111827; font-size:14px; font-weight:600;">${formattedStartTime}</td>
                  </tr>
                  ${resourceRow}
                </table>
                <p style="margin:24px 0 0 0; color:#374151; font-size:14px; line-height:1.6;">
                  No tienes que hacer nada más. Te esperamos.<br />
                  Recuerda: se paga en el negocio, no aquí.
                </p>
                ${manageParagraph}
                <p style="margin:24px 0 0 0; color:#9ca3af; font-size:12px; line-height:1.6;">
                  Este es un aviso automático de ${tenantName}. No respondas a este email.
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
