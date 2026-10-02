/**
 * HTML template for the customer's own cancellation receipt (Hito 22a,
 * migration approved by the founder on 2026-10-02): sent to the end `User`
 * who just cancelled from their booking link, so they keep written proof.
 * Same layout as `booking-cancelled-after-confirmed.template.ts` (tenant
 * name, never the platform's; neutral CTA; `escapeHtml` everywhere). The copy
 * says the customer did it and that the business already knows; it never
 * says "confirmado". Copy: Developers' working text, not signed off by Marketing.
 */

import { escapeHtml, formatBookingStartTime, toSingleLineText } from "../format-email";

export interface CustomerCancellationReceiptEmailData {
  /** `Tenant.name`. */
  tenantName: string;
  /** `Service.name`. */
  serviceName: string;
  /** Name of THIS booking (`Booking.contactName ?? User.name`, resolved by the caller). */
  customerName: string;
  /** `Booking.startTime`, rendered in `tenant.timezone`. */
  startTime: Date;
  /** `Tenant.timezone` (IANA); used to format the time, never shown. */
  timezone: string;
  /** Absolute portal URL with UTM params, built by the caller. */
  portalUrl: string;
}

export interface RenderedEmail {
  subject: string;
  html: string;
}

/**
 * Renders the subject + HTML body of the customer's cancellation receipt.
 *
 * @param data - see {@link CustomerCancellationReceiptEmailData}.
 */
export function renderCustomerCancellationReceiptEmail(data: CustomerCancellationReceiptEmailData): RenderedEmail {
  const formattedStartTime = escapeHtml(formatBookingStartTime(data.startTime, data.timezone));
  const serviceName = escapeHtml(data.serviceName);
  const customerName = escapeHtml(data.customerName);
  const tenantName = escapeHtml(data.tenantName);
  const portalUrl = escapeHtml(data.portalUrl);

  const plainTenantName = toSingleLineText(data.tenantName);
  const subject = `Has cancelado tu reserva en ${plainTenantName}`;
  const preheader = `Tu reserva en ${plainTenantName} queda cancelada. El negocio ya está avisado.`;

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
                <h1 style="margin:0 0 16px 0; color:#111827; font-size:20px; font-weight:700;">Has cancelado tu reserva en ${tenantName}</h1>
                <p style="margin:0 0 16px 0; color:#374151; font-size:14px; line-height:1.6;">
                  Hola ${customerName},<br /><br />
                  Hemos cancelado tu reserva como nos has pedido. ${tenantName} ya está avisado.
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
                  Si quieres, puedes elegir otro horario en ${tenantName} cuando te venga bien: solo necesitas tu nombre y tu teléfono.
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
