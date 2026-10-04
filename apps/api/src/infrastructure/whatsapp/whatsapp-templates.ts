/**
 * The WhatsApp message templates of the booking notices (WhatsApp fase 1). Every business-initiated WhatsApp message
 * must use a template Meta approved beforehand, so the wording lives here, once for every business: the business's
 * name goes in as a variable (white label; the sender name the customer sees is the business's own number).
 *
 * All are Utility templates (updates on a booking the customer made), never Marketing. Registered in Meta with
 * `npm run whatsapp:templates --workspace=apps/api` (`scripts/register-whatsapp-templates.ts`).
 *
 * Meta's rules the texts follow: variables `{{1}}..{{n}}` numbered in order, a body that neither starts nor ends with a
 * variable, and parameters without line breaks, tabs or more than four spaces in a row (`toTemplateParameter`).
 */

/** Template language registered in Meta. */
export const WHATSAPP_TEMPLATE_LANGUAGE = "es";

export type WhatsAppTemplateKey =
  | "bookingConfirmed"
  | "bookingRejected"
  | "bookingCancelled"
  | "customerCancellationReceipt"
  | "bookingRescheduled"
  | "bookingReminder";

export interface WhatsAppTemplateDefinition {
  /** Template name in Meta (lowercase and underscores). */
  name: string;
  category: "UTILITY";
  /** Body with `{{n}}` placeholders. */
  body: string;
  /** Sample values Meta's review needs, one per placeholder, in order. */
  example: readonly string[];
}

/**
 * Shared parameter order: 1 customer's first name, 2 business name, 3 service, 4 date, 5 time and, when present,
 * 6 a link (the booking link or the business's booking page).
 */
export const WHATSAPP_TEMPLATES: Readonly<Record<WhatsAppTemplateKey, WhatsAppTemplateDefinition>> = {
  bookingConfirmed: {
    name: "reserva_confirmada",
    category: "UTILITY",
    body:
      "Hola {{1}}, {{2}} ha confirmado tu reserva de {{3}} el {{4}} a las {{5}}.\n\n" +
      "Para verla, cambiarla o cancelarla: {{6}}\n\n" +
      "Si no puedes venir, avisa con tiempo.",
    example: ["Lucía", "Estudio Olivo", "Sesión completa", "jueves, 8 de octubre", "10:30", "https://example.com/estudio-olivo/reserva/abc"],
  },
  bookingRejected: {
    name: "reserva_no_disponible",
    category: "UTILITY",
    body:
      "Hola {{1}}, {{2}} no puede atender tu solicitud de {{3}} el {{4}} a las {{5}}.\n\n" +
      "Puedes elegir otro horario aquí: {{6}}\n\n" +
      "Gracias por tu comprensión.",
    example: ["Lucía", "Estudio Olivo", "Sesión completa", "jueves, 8 de octubre", "10:30", "https://example.com/estudio-olivo/reservar"],
  },
  bookingCancelled: {
    name: "reserva_cancelada",
    category: "UTILITY",
    body:
      "Hola {{1}}, {{2}} ha cancelado tu reserva de {{3}} del {{4}} a las {{5}}.\n\n" +
      "Puedes reservar otro horario aquí: {{6}}\n\n" +
      "Disculpa las molestias.",
    example: ["Lucía", "Estudio Olivo", "Sesión completa", "jueves, 8 de octubre", "10:30", "https://example.com/estudio-olivo/reservar"],
  },
  customerCancellationReceipt: {
    name: "cancelacion_recibida",
    category: "UTILITY",
    body:
      "Hola {{1}}, {{2}} ha recibido la cancelación de tu reserva de {{3}} del {{4}} a las {{5}}.\n\n" +
      "No tienes que hacer nada más.",
    example: ["Lucía", "Estudio Olivo", "Sesión completa", "jueves, 8 de octubre", "10:30"],
  },
  bookingRescheduled: {
    name: "reserva_cambio_hora",
    category: "UTILITY",
    body:
      "Hola {{1}}, {{2}} ha cambiado la hora de tu reserva de {{3}}. Ahora es el {{4}} a las {{5}}.\n\n" +
      "Para verla, cambiarla o cancelarla: {{6}}\n\n" +
      "Si la nueva hora no te viene bien, avisa al negocio.",
    example: ["Lucía", "Estudio Olivo", "Sesión completa", "jueves, 8 de octubre", "11:00", "https://example.com/estudio-olivo/reserva/abc"],
  },
  bookingReminder: {
    name: "recordatorio_reserva",
    category: "UTILITY",
    body:
      "Hola {{1}}, te recordamos tu reserva en {{2}}: {{3}}, el {{4}} a las {{5}}.\n\n" +
      "Para verla o cancelarla: {{6}}\n\n" +
      "Te esperamos.",
    example: ["Lucía", "Estudio Olivo", "Sesión completa", "jueves, 8 de octubre", "10:30", "https://example.com/estudio-olivo/reserva/abc"],
  },
};

/** Data of one notice; `link` is required by every template except the cancellation receipt. */
export interface WhatsAppNoticeData {
  customerName: string;
  tenantName: string;
  serviceName: string;
  startTime: Date;
  /** `Tenant.timezone` (IANA). */
  timezone: string;
  link?: string;
}

const MAX_TEXT_PARAMETER_LENGTH = 120;
const MAX_LINK_PARAMETER_LENGTH = 600;
const MAX_FIRST_NAME_LENGTH = 40;

/**
 * Makes a value safe as a template parameter: control and separator characters become spaces, whitespace is
 * collapsed and the result is cut to `maxLength` code points. An empty result becomes `-` (Meta rejects empty ones).
 */
export function toTemplateParameter(value: string, maxLength = MAX_TEXT_PARAMETER_LENGTH): string {
  const singleLine = value
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  const cut = Array.from(singleLine).slice(0, maxLength).join("").trim();
  return cut.length > 0 ? cut : "-";
}

/** First word of the booking's name: enough for a greeting, less personal data in the message. */
export function firstName(name: string): string {
  const first = toTemplateParameter(name, MAX_FIRST_NAME_LENGTH).split(" ")[0] ?? "";
  return first.length > 0 ? first : "-";
}

/**
 * Date and time of the booking on the business's clock, e.g. `["jueves, 8 de octubre", "10:30"]`. No year: public
 * bookings are at most a few weeks ahead. Falls back to the ISO date and UTC time with an invalid zone.
 */
export function formatNoticeDateTime(startTime: Date, timezone: string): [string, string] {
  try {
    const date = new Intl.DateTimeFormat("es-ES", { timeZone: timezone, weekday: "long", day: "numeric", month: "long" }).format(startTime);
    const time = new Intl.DateTimeFormat("es-ES", { timeZone: timezone, hour: "2-digit", minute: "2-digit" }).format(startTime);
    return [date, time];
  } catch {
    const iso = startTime.toISOString();
    return [iso.slice(0, 10), iso.slice(11, 16)];
  }
}

/**
 * Body parameters of `key` for one notice, in the template's order, already made safe.
 *
 * @throws Error when the template needs a link and `data.link` is missing (a programming error, not user input).
 */
export function buildTemplateParameters(key: WhatsAppTemplateKey, data: WhatsAppNoticeData): string[] {
  const [date, time] = formatNoticeDateTime(data.startTime, data.timezone);
  const parameters = [
    firstName(data.customerName),
    toTemplateParameter(data.tenantName),
    toTemplateParameter(data.serviceName),
    toTemplateParameter(date),
    toTemplateParameter(time),
  ];
  if (placeholderCount(WHATSAPP_TEMPLATES[key].body) === 6) {
    if (data.link === undefined) {
      throw new Error(`WhatsApp template ${key} needs a link.`);
    }
    parameters.push(toTemplateParameter(data.link, MAX_LINK_PARAMETER_LENGTH));
  }
  return parameters;
}

/** Number of distinct `{{n}}` placeholders in a body. */
export function placeholderCount(body: string): number {
  return new Set(body.match(/\{\{\d+\}\}/g) ?? []).size;
}
