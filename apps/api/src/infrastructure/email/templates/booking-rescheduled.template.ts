/**
 * HTML template for "your booking changed time" (Hito 26d), sent to the end
 * `User` when the business moves a `CONFIRMED` booking from the panel. Same
 * white-label layout as `booking-reminder.template.ts` (tenant name in header
 * and footer, never the platform's). Shows the old time struck through and the
 * new one, plus the new booking link (its token depends on the start time).
 */

import { escapeHtml, formatBookingStartTime, toSingleLineText } from "../format-email";
import type { RenderedEmail } from "./booking-confirmed.template";

export interface BookingRescheduledEmailData {
  /** `Tenant.name`. */
  tenantName: string;
  /** `Service.name`. */
  serviceName: string;
  /** `Booking.contactName ?? User.name`. */
  customerName: string;
  /** The start time before the change. */
  previousStartTime: Date;
  /** The new `Booking.startTime`, rendered in `timezone`. */
  startTime: Date;
  /** `Tenant.timezone` (IANA name); used to format times, never shown. */
  timezone: string;
  /** `Resource.name`, only when the tenant has more than one active resource. */
  resourceName?: string;
  /** Absolute link to view, move or cancel the booking (built for the NEW start time). */
  manageUrl: string;
}

/**
 * Renders the subject + HTML body of the "booking moved" email.
 *
 * @param data - see {@link BookingRescheduledEmailData}.
 * @returns `subject` (plain text) and `html` (full HTML document).
 */
export function renderBookingRescheduledEmail(data: BookingRescheduledEmailData): RenderedEmail {
  const formattedStartTime = escapeHtml(formatBookingStartTime(data.startTime, data.timezone));
  const formattedPrevious = escapeHtml(formatBookingStartTime(data.previousStartTime, data.timezone));
  const serviceName = escapeHtml(data.serviceName);
  const customerName = escapeHtml(data.customerName);
  const tenantName = escapeHtml(data.tenantName);
  const resourceName = data.resourceName !== undefined ? escapeHtml(data.resourceName) : undefined;

  const plainTenantName = toSingleLineText(data.tenantName);
  const subject = `Tu reserva en ${plainTenantName} ha cambiado de hora`;
  const preheader = `${plainTenantName} ha cambiado la hora de tu reserva. Aquí tienes la nueva.`;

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
                <h1 style="margin:0 0 16px 0; color:#111827; font-size:20px; font-weight:700;">Tu reserva ha cambiado de hora</h1>
                <p style="margin:0 0 24px 0; color:#374151; font-size:14px; line-height:1.6;">
                  Hola ${customerName},<br /><br />
                  ${tenantName} ha cambiado la hora de tu reserva. Sigue confirmada con la nueva hora.
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb; border-radius:6px; overflow:hidden;">
                  <tr>
                    <td style="padding:14px 16px; background-color:#f9fafb; border-bottom:1px solid #e5e7eb; color:#6b7280; font-size:12px; text-transform:uppercase; letter-spacing:0.4px; width:110px;">Servicio</td>
                    <td style="padding:14px 16px; background-color:#f9fafb; border-bottom:1px solid #e5e7eb; color:#111827; font-size:14px; font-weight:600;">${serviceName}</td>
                  </tr>
                  <tr>
                    <td style="padding:14px 16px; border-bottom:1px solid #e5e7eb; color:#6b7280; font-size:12px; text-transform:uppercase; letter-spacing:0.4px;">Antes</td>
                    <td style="padding:14px 16px; border-bottom:1px solid #e5e7eb; color:#6b7280; font-size:14px; text-decoration:line-through;">${formattedPrevious}</td>
                  </tr>
                  <tr>
                    <td style="padding:14px 16px; ${resourceRow === "" ? "" : "border-bottom:1px solid #e5e7eb; "}color:#6b7280; font-size:12px; text-transform:uppercase; letter-spacing:0.4px;">Nueva hora</td>
                    <td style="padding:14px 16px; ${resourceRow === "" ? "" : "border-bottom:1px solid #e5e7eb; "}color:#111827; font-size:14px; font-weight:600;">${formattedStartTime}</td>
                  </tr>
                  ${resourceRow}
                </table>
                <p style="margin:24px 0 0 0; color:#374151; font-size:14px; line-height:1.6;">
                  ¿No te viene bien? <a href="${escapeHtml(data.manageUrl)}" style="color:#111827; font-weight:600;">Abre tu reserva</a> para elegir otra hora o cancelarla.
                </p>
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
