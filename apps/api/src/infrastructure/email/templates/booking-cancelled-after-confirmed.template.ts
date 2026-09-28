/**
 * HTML template for the "your ALREADY-CONFIRMED booking was cancelled"
 * notification email (Hito 13, `docs/hitos/13d_noshow_notification.md`,
 * founder-approved scope extension) — sent to the end `User` when an
 * `Operator` applies `PATCH /api/bookings/:id { status: 'CANCELLED',
 * expectedStatus: 'CONFIRMED' }` on a booking that was already `CONFIRMED`.
 *
 * This is a DIFFERENT scenario from `booking-cancelled.template.ts` (which
 * covers `PENDING -> CANCELLED`, i.e. a request that was never accepted in
 * the first place) — do not merge or reuse that template/copy here. This
 * booking WAS confirmed, so the copy never says "no hemos podido confirmar
 * tu solicitud" (that phrasing belongs exclusively to the PENDING-rejection
 * case) and never invents a reason or implies the customer did anything
 * wrong (Hito 13 scope note). Lexical discipline of `docs/hitos/08c_fase3_marketing_strategy.md`
 * (section 3) still applies: "reservar"/"confirmar" keep their precise
 * meanings — this email neither asks the customer to "reservar" nor claims
 * anything is still "confirmado".
 *
 * Same pattern as the other customer-facing templates in this directory:
 * table-based layout + inline styles only, deliberately un-themed, tenant
 * name (never the platform's) in header/footer, `escapeHtml` on every
 * interpolated value, `formatBookingStartTime` for the local date/time
 * (no IANA zone id), neutral (never red) CTA button/accent.
 *
 * **COPY: SIGNED OFF** (`docs/hitos/14d_copy_signoff_followup.md`). Marketing reviewed
 * and tightened the opening paragraph (the single most important sentence in this
 * email — it must land immediately, since the whole point of sending it is to stop a
 * no-show for an appointment that no longer exists); everything else — the "ya no
 * tienes que acudir" reassurance, the CTA copy, the footer — was already the correct,
 * approved phrasing (verbatim match of the sibling `booking-cancelled.template.ts`'s
 * signed recovery sentence and CTA button text, `13b`) and ships unchanged.
 */

import { escapeHtml, formatBookingStartTime, toSingleLineText } from "../format-email";

export interface BookingCancelledAfterConfirmedEmailData {
  /** `Tenant.name`. */
  tenantName: string;
  /** `Service.name`. */
  serviceName: string;
  /** Name of THIS booking (`Booking.contactName ?? User.name`, resolved by the caller). */
  customerName: string;
  /** `Booking.startTime`, rendered in `tenant.timezone`. */
  startTime: Date;
  /** `Tenant.timezone` (IANA name, e.g. `"Europe/Madrid"`); used to format the time, never shown. */
  timezone: string;
  /**
   * Full, absolute URL to the tenant's public booking portal, with UTM
   * params already appended by the caller (`notification.service.ts`,
   * `utm_campaign=booking_confirmed_cancelled_recovery` — a DISTINCT
   * campaign from the PENDING-rejection recovery link, so the two recovery
   * flows stay measurable separately). This template stays pure/no-I/O,
   * same as every other template in this directory.
   */
  portalUrl: string;
}

export interface RenderedEmail {
  subject: string;
  html: string;
}

/**
 * Renders the subject + HTML body for the "confirmed booking was cancelled"
 * notification.
 *
 * @param data - see {@link BookingCancelledAfterConfirmedEmailData}.
 * @returns `subject` (plain text) and `html` (full HTML document, ready to
 * pass as `resend.emails.send({ html, ... })`).
 */
export function renderBookingCancelledAfterConfirmedEmail(
  data: BookingCancelledAfterConfirmedEmailData,
): RenderedEmail {
  const formattedStartTime = escapeHtml(formatBookingStartTime(data.startTime, data.timezone));
  const serviceName = escapeHtml(data.serviceName);
  const customerName = escapeHtml(data.customerName);
  const tenantName = escapeHtml(data.tenantName);
  // `portalUrl` is server-constructed (tenant slug + fixed UTM params, never
  // raw customer input), but still escaped before landing in an `href` —
  // same defense-in-depth discipline as every other interpolated value here.
  const portalUrl = escapeHtml(data.portalUrl);

  const plainTenantName = toSingleLineText(data.tenantName);
  const subject = `Tu cita en ${plainTenantName} ha sido cancelada`;
  const preheader = `Tu cita confirmada en ${plainTenantName} ha sido cancelada.`;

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
                <h1 style="margin:0 0 16px 0; color:#111827; font-size:20px; font-weight:700;">Tu cita en ${tenantName} ha sido cancelada</h1>
                <p style="margin:0 0 16px 0; color:#374151; font-size:14px; line-height:1.6;">
                  Hola ${customerName},<br /><br />
                  Tu cita en ${tenantName} estaba confirmada, pero ha sido cancelada:
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb; border-radius:6px; overflow:hidden; margin-bottom:24px;">
                  <tr>
                    <td style="padding:14px 16px; background-color:#f9fafb; border-bottom:1px solid #e5e7eb; color:#6b7280; font-size:12px; text-transform:uppercase; letter-spacing:0.4px; width:110px;">Servicio</td>
                    <td style="padding:14px 16px; background-color:#f9fafb; border-bottom:1px solid #e5e7eb; color:#111827; font-size:14px; font-weight:600;">${serviceName}</td>
                  </tr>
                  <tr>
                    <td style="padding:14px 16px; color:#6b7280; font-size:12px; text-transform:uppercase; letter-spacing:0.4px;">Hora</td>
                    <td style="padding:14px 16px; color:#111827; font-size:14px; font-weight:600;">${formattedStartTime}</td>
                  </tr>
                </table>
                <p style="margin:0 0 20px 0; color:#374151; font-size:14px; line-height:1.6;">
                  Ya no tienes que acudir a esta cita. Si quieres, puedes elegir otro horario en ${tenantName} ahora mismo: solo necesitas tu nombre y tu teléfono.
                </p>
                <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px 0;">
                  <tr>
                    <td style="border-radius:6px; background-color:#111827;">
                      <a href="${portalUrl}" style="display:inline-block; padding:12px 20px; color:#ffffff; font-size:14px; font-weight:600; text-decoration:none; border-radius:6px;">Buscar otro horario en ${tenantName}</a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0; color:#9ca3af; font-size:12px; line-height:1.6;">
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
