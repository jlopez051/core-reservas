import type { CrmTagColorKey } from "@core-reservas/types";
import { WEEKDAY_LONG_LABELS } from "@/lib/finanzas-format";
import type { FinanceWeekday } from "@/types/finance";
import type {
  CrmCommunicationChannel,
  CrmCommunicationKind,
  CrmCommunicationStatus,
  CrmDayBand,
  CrmExpectedVisit,
  CrmSegment,
} from "@/types/crm";

/**
 * Pure formatting helpers for the CRM screens (Hito 20). Testable without
 * React (`lib/crm-format.test.ts`). Copy SIN FIRMA DE MARKETING.
 */

export const CRM_SEGMENT_LABELS: Record<CrmSegment, string> = {
  lost: "Perdido",
  at_risk: "En riesgo",
  vip: "VIP",
  recurring: "Recurrente",
  new: "Nuevo",
  occasional: "Ocasional",
  no_visits: "Sin visita",
};

/** One-line explanation of each segment, shown as the chip's `title` and on
 * the profile, so the Operator knows WHY a customer is in it. */
export const CRM_SEGMENT_DESCRIPTIONS: Record<CrmSegment, string> = {
  lost: "Sin visitas desde hace 270 días o más y sin reservas futuras.",
  at_risk: "Sin visitas desde hace 180 días o más y sin reservas futuras.",
  vip: "Entre el 10 % que más ha gastado en los últimos 12 meses.",
  recurring: "Dos o más visitas en los últimos 90 días.",
  new: "Primera visita en los últimos 90 días.",
  occasional: "Ha venido alguna vez, pero no con frecuencia reciente.",
  no_visits: "Todavía no tiene ninguna reserva completada.",
};

/** Tone classes per segment. Only existing theme tokens (status tokens and
 * the tenant brand mix), never a hardcoded color. */
export const CRM_SEGMENT_TONE: Record<CrmSegment, string> = {
  lost: "bg-status-cancelled text-status-cancelled-foreground",
  at_risk: "bg-status-pending text-status-pending-foreground",
  vip: "bg-[color-mix(in_oklab,var(--brand-primary)_22%,var(--surface))] text-ink",
  recurring: "bg-status-confirmed text-status-confirmed-foreground",
  new: "bg-[color-mix(in_oklab,var(--brand-primary)_10%,var(--surface))] text-ink",
  occasional: "bg-muted text-ink-muted",
  no_visits: "bg-muted text-ink-muted",
};

const DATE_LOCALE = "es-ES";

/** `"12 sept 2026"`, or `"—"` for `null`. */
export function formatCrmDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(DATE_LOCALE, { day: "numeric", month: "short", year: "numeric" });
}

/** `"12 sept 2026, 10:30"`. */
export function formatCrmDateTime(iso: string): string {
  return new Date(iso).toLocaleString(DATE_LOCALE, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Average gap between visits: `"cada 21 días"`, `"cada día"`, or `"—"`. */
export function formatVisitFrequency(days: number | null): string {
  if (days === null) return "—";
  const rounded = Math.max(1, Math.round(days));
  return rounded === 1 ? "cada día" : `cada ${rounded} días`;
}

/** Tag pill tone per palette key (`CRM_TAG_COLOR_KEYS` in `@core-reservas/types`).
 * Every key maps to an existing theme token, never a raw color. */
export const CRM_TAG_TONE: Record<CrmTagColorKey, string> = {
  neutral: "bg-muted text-ink",
  brand: "bg-[color-mix(in_oklab,var(--brand-primary)_22%,var(--surface))] text-ink",
  success: "bg-status-confirmed text-status-confirmed-foreground",
  warning: "bg-status-pending text-status-pending-foreground",
  danger: "bg-status-cancelled text-status-cancelled-foreground",
  info: "bg-status-completed text-status-completed-foreground",
};

export const CRM_TAG_COLOR_LABELS: Record<CrmTagColorKey, string> = {
  neutral: "Gris",
  brand: "Color de marca",
  success: "Verde",
  warning: "Ámbar",
  danger: "Rojo",
  info: "Azul",
};

/** Communication log copy (Hito 20f, A2). */
export const CRM_COMMUNICATION_KIND_LABELS: Record<CrmCommunicationKind, string> = {
  BOOKING_CONFIRMED: "Reserva confirmada",
  BOOKING_REJECTED: "Solicitud rechazada",
  BOOKING_CANCELLED_AFTER_CONFIRMED: "Reserva cancelada",
  BOOKING_CANCELLED_BY_CUSTOMER: "Cancelación del cliente",
  BOOKING_REMINDER: "Recordatorio del día antes",
};

export const CRM_COMMUNICATION_STATUS_LABELS: Record<CrmCommunicationStatus, string> = {
  SENT: "Enviado",
  FAILED: "Error al enviar",
  SKIPPED_NO_EMAIL: "No enviado: sin email",
};

export const CRM_COMMUNICATION_CHANNEL_LABELS: Record<CrmCommunicationChannel, string> = {
  EMAIL: "Email",
  WHATSAPP: "WhatsApp",
};

export const CRM_COMMUNICATION_STATUS_TONE: Record<CrmCommunicationStatus, string> = {
  SENT: "bg-status-confirmed text-status-confirmed-foreground",
  FAILED: "bg-status-cancelled text-status-cancelled-foreground",
  SKIPPED_NO_EMAIL: "bg-muted text-ink-muted",
};

// --- Hito 20g: per-customer analytics copy ------------------------------------

export const CRM_DAY_BAND_LABELS: Record<CrmDayBand, string> = {
  morning: "por la mañana",
  midday: "a mediodía",
  afternoon: "por la tarde",
  evening: "por la noche",
};

/** `"Suele venir los martes por la tarde."` (plural weekday: "sábados"). */
export function describePreferredSlot(weekday: FinanceWeekday | null, band: CrmDayBand | null): string | null {
  if (!weekday || !band) return null;
  const day = WEEKDAY_LONG_LABELS[weekday];
  const plural = day.endsWith("s") ? day : `${day}s`;
  return `Suele venir los ${plural} ${CRM_DAY_BAND_LABELS[band]}.`;
}

/** `10.2` -> `"10,2"` (Spanish decimal comma, at most one decimal). */
export function formatDecimal(value: number): string {
  return value.toLocaleString(DATE_LOCALE, { maximumFractionDigits: 1 });
}

function days(n: number): string {
  return n === 1 ? "1 día" : `${n} días`;
}

/** "Próxima visita esperada" as a figure plus a hint. */
export function describeExpectedVisit(visit: CrmExpectedVisit): { value: string; hint: string } {
  switch (visit.status) {
    case "booked":
      return { value: "Tiene reserva", hint: `el ${formatCrmDate(visit.expectedAt)}` };
    case "on_time":
      return {
        value: formatCrmDate(visit.expectedAt),
        hint: visit.daysUntil === 0 ? "a tiempo: le toca hoy" : `a tiempo: le toca en ${days(visit.daysUntil ?? 0)}`,
      };
    case "late":
      return { value: `Se retrasa ${days(visit.daysLate ?? 0)}`, hint: `le tocaba el ${formatCrmDate(visit.expectedAt)}` };
    case "unknown":
      return { value: "—", hint: "hace falta un mínimo de 2 visitas" };
  }
}

/** `"Gasta más que el 75 % de tus clientes"`, or `null` without a percentile. */
export function describeSpendPercentile(percentile: number | null): string | null {
  if (percentile === null) return null;
  if (percentile >= 1) return "Es quien más ha gastado de tus clientes";
  return `Gasta más que el ${Math.round(percentile * 100)} % de tus clientes`;
}

/** Ticket vs the business mean; within ±5 % reads "en la media". */
export function describeTicketDifference(rate: number | null): string | null {
  if (rate === null) return null;
  const pct = Math.round(Math.abs(rate) * 100);
  if (pct < 5) return "en la media del negocio";
  return rate > 0 ? `un ${pct} % más alto que la media` : `un ${pct} % más bajo que la media`;
}

/** Booking lead time: `"el mismo día"`, `"1 día"`, `"12 días"`. */
export function formatLeadDays(value: number | null): string {
  if (value === null) return "—";
  if (value < 1) return "el mismo día";
  return days(Math.round(value));
}

/** Notice given when cancelling: hours below a day, days above. */
export function formatNoticeHours(hours: number | null): string {
  if (hours === null) return "—";
  if (hours < 24) return `${Math.max(0, Math.round(hours))} h`;
  return days(Math.round(hours / 24));
}
