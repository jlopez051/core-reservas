/**
 * HTML template for the day-before reminder (Hito 26c), sent to the end
 * `User` of a `CONFIRMED` booking by `services/booking-reminder.service.ts`.
 * Same white-label layout and inline-style subset as
 * `booking-confirmed.template.ts` (tenant name in header and footer, never the
 * platform's). The time shows no IANA zone id (`formatBookingStartTime`).
 */

import { escapeHtml, formatBookingStartTime, toSingleLineText } from "../format-email";
import type { RenderedEmail } from "./booking-confirmed.template";

export interface BookingReminderEmailData {
  /** `Tenant.name`. */
  tenantName: string;
  /** `Service.name`. */
  serviceName: string;
  /** `Booking.contactName ?? User.name`. */
  customerName: string;
  /** `Booking.startTime`, rendered in `timezone`. */
  startTime: Date;
  /** `Tenant.timezone` (IANA name); used to format times, never shown. */
  timezone: string;
  /** `Resource.name`, only when the tenant has more than one active resource. */
  resourceName?: string;
  /** Absolute link to view or cancel the booking. */
  manageUrl: string;
  /** Last moment the customer can cancel from the link (`customer-cancel.rules.ts`). */
  cancelDeadline: Date;
}

/**
 * Renders the subject + HTML body of the reminder.
 *
 * @param data - see {@link BookingReminderEmailData}.
 * @returns `subject` (plain text) and `html` (full HTML document).
 */
export function renderBookingReminderEmail(data: BookingReminderEmailData): RenderedEmail {
  const formattedStartTime = escapeHtml(formatBookingStartTime(data.startTime, data.timezone));
  const formattedDeadline = escapeHtml(formatBookingStartTime(data.cancelDeadline, data.timezone));
  const serviceName = escapeHtml(data.serviceName);
  const customerName = escapeHtml(data.customerName);
  const tenantName = escapeHtml(data.tenantName);
  const resourceName = data.resourceName !== undefined ? escapeHtml(data.resourceName) : undefined;

  const plainTenantName = toSingleLineText(data.tenantName);
  const subject = `Recordatorio: tu reserva en ${plainTenantName}`;
  const preheader = `Te esperamos en ${plainTenantName}. Aquí tienes los detalles de tu reserva.`;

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
                <h1 style="margin:0 0 16px 0; color:#111827; font-size:20px; font-weight:700;">Te esperamos en ${tenantName}</h1>
                <p style="margin:0 0 24px 0; color:#374151; font-size:14px; line-height:1.6;">
                  Hola ${customerName},<br /><br />
                  Te recordamos tu reserva.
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
                  ¿No puedes venir? <a href="${escapeHtml(data.manageUrl)}" style="color:#111827; font-weight:600;">Cancela tu reserva</a> antes del ${formattedDeadline} y dejarás el hueco libre para otra persona.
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
