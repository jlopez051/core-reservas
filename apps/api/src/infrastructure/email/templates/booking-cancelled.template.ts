/**
 * HTML template for the "booking not confirmed" (rejection) notification
 * email (Hito 9, Fase A) — sent to the end `User` when an `Operator`
 * applies `PATCH /api/bookings/:id { status: 'CANCELLED' }` on a `PENDING`
 * booking. Same pattern as `new-booking-pending.template.ts` (Hito 8,
 * Fase 4): table-based layout + inline styles only, deliberately
 * un-themed — see the class-level doc comment on
 * `booking-confirmed.template.ts` for why (both new templates make the
 * same scope decision).
 *
 * Hito 12 (M3 / B2, `docs/hitos/11b_pulido_marketing.md`): WHITE-LABEL — header
 * and footer carry `tenant.name` (never the platform's name); no IANA zone id
 * in the date; and the unsupported claim "menos de un minuto" (already
 * ordered out by `10b` R4, no data behind it) is gone from preheader and body.
 * The two replacement sentences are now Marketing-signed (Hito 13,
 * `docs/hitos/13b_copy_signoff.md`): the preheader was rewritten to drop
 * "disponible" (08c's lexical discipline reserves that word for the live
 * slot grid, not a post-rejection notice) and tie back to the subject line;
 * the body sentence ("Puedes elegir otro horario…") is signed off unchanged
 * — it already carries the "solo 2 datos" promise with no forbidden words.
 *
 * Copy is the text from `docs/hitos/09b_blueprint_marketing.md`,
 * section 4 (subject/preheader/body) — not paraphrased, except for the
 * points above. Per that document:
 * neither "Rechazada" nor "Cancelada" appears anywhere in customer-facing
 * copy (section 4's rationale), the CTA button/accent is neutral (NEVER
 * red — section 4, "notes for Developers"), and the summary
 * (Servicio/Hora) is placed BEFORE the explanation paragraph, unlike the
 * confirmed template's ordering — both deliberate, matching the source
 * document exactly.
 */

import { escapeHtml, formatBookingStartTime, toSingleLineText } from "../format-email";

export interface BookingCancelledEmailData {
  /** `Tenant.name`. */
  tenantName: string;
  /** `Service.name`. */
  serviceName: string;
  /** `User.name` (the end customer whose booking was not confirmed). */
  customerName: string;
  /** `Booking.startTime`, rendered in `tenant.timezone`. */
  startTime: Date;
  /** `Tenant.timezone` (IANA name, e.g. `"Europe/Madrid"`); used to format the time, never shown. */
  timezone: string;
  /**
   * Full, absolute URL to the tenant's public booking portal, with the
   * UTM params `09b` section 4's "Notes for Developers" specifies already
   * appended (`utm_source=email&utm_medium=transactional&utm_campaign=booking_rejected_recovery`)
   * — built by `notification.service.ts` (this template stays pure/no-I/O,
   * same as every other template in this directory), never a bare slug.
   */
  portalUrl: string;
}

export interface RenderedEmail {
  subject: string;
  html: string;
}

/**
 * Renders the subject + HTML body for the booking-cancelled (rejection)
 * notification.
 *
 * @param data - see {@link BookingCancelledEmailData}.
 * @returns `subject` (plain text) and `html` (full HTML document, ready to
 * pass as `resend.emails.send({ html, ... })`).
 */
export function renderBookingCancelledEmail(data: BookingCancelledEmailData): RenderedEmail {
  const formattedStartTime = escapeHtml(formatBookingStartTime(data.startTime, data.timezone));
  const serviceName = escapeHtml(data.serviceName);
  const customerName = escapeHtml(data.customerName);
  const tenantName = escapeHtml(data.tenantName);
  // `portalUrl` is a server-constructed URL (tenant slug + fixed UTM
  // params, never raw customer input), but it is still interpolated into
  // an `href` attribute — escaping keeps the same defense-in-depth
  // discipline as every other interpolated value in this file.
  const portalUrl = escapeHtml(data.portalUrl);

  const subject = `No hemos podido confirmar tu solicitud en ${toSingleLineText(data.tenantName)}`;
  const preheader = "No hemos podido confirmar tu solicitud, pero puedes elegir otro horario.";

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
                <h1 style="margin:0 0 16px 0; color:#111827; font-size:20px; font-weight:700;">No hemos podido confirmar tu solicitud en ${tenantName}</h1>
                <p style="margin:0 0 16px 0; color:#374151; font-size:14px; line-height:1.6;">
                  Hola ${customerName},<br /><br />
                  Tu solicitud no ha podido confirmarse:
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
                <p style="margin:0 0 24px 0; color:#374151; font-size:14px; line-height:1.6;">
                  ${tenantName} no tiene disponibilidad para ese horario. Esto no significa que hayas hecho nada mal
                  — a veces la agenda del negocio no encaja con la hora solicitada.
                </p>
                <p style="margin:0 0 20px 0; color:#374151; font-size:14px; line-height:1.6;">
                  Puedes elegir otro horario en ${tenantName} ahora mismo: solo necesitas tu nombre y tu teléfono.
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
