import { CRM_TAG_COLOR_KEYS, type CrmTagColorKey } from "@core-reservas/types";
import type { CrmListRow, CrmSegment } from "./crm.rules";

/**
 * Pure rules for the CRM's manual records (Hito 20, parte B,
 * `docs/hitos/20a_crm_propuesta_alcance.md` §2.1, §2.4, §2.5): note bodies,
 * tag names/colors, and the CSV export. Shared by the Zod schemas (fast
 * rejection at the HTTP edge) and `crm.service.ts` (defense in depth).
 */

export const NOTE_BODY_MAX_LENGTH = 2000;
export const TAG_NAME_MAX_LENGTH = 40;
/** Hard cap per tenant: a catalog, not a free-form label per customer. */
export const MAX_TAGS_PER_TENANT = 50;

export function isValidNoteBody(body: string): boolean {
  const trimmed = body.trim();
  return trimmed.length > 0 && trimmed.length <= NOTE_BODY_MAX_LENGTH;
}

export function isValidTagName(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length > 0 && trimmed.length <= TAG_NAME_MAX_LENGTH;
}

export function isValidTagColorKey(value: string): value is CrmTagColorKey {
  return (CRM_TAG_COLOR_KEYS as readonly string[]).includes(value);
}

// --- CSV export --------------------------------------------------------------

/** First characters a spreadsheet may evaluate as a formula (OWASP "CSV
 * injection"). Free-text cells starting with one get a leading `'`. */
const FORMULA_PREFIXES = ["=", "+", "-", "@", "\t", "\r"];

/**
 * Escapes one CSV cell (RFC 4180: quote when it contains `"`, `,`, `;`, CR or
 * LF; double inner quotes). `neutralizeFormula` prefixes `'` to free text
 * that could run as a spreadsheet formula. Phone numbers skip it: they are
 * validated as `+` and digits only, so they can never carry a formula.
 */
export function escapeCsvCell(value: string, neutralizeFormula = true): string {
  let v = value;
  if (neutralizeFormula && FORMULA_PREFIXES.some((p) => v.startsWith(p))) {
    v = `'${v}`;
  }
  return /[",;\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export interface CrmCsvRow extends CrmListRow {
  tagNames: string[];
}

export const CRM_CSV_HEADER = [
  "Nombre",
  "Teléfono",
  "Email",
  "Segmento",
  "Visitas",
  "Última visita",
  "Próxima reserva",
  "Gasto total",
  "Moneda",
  "Etiquetas",
  "Cliente desde",
  "Ausencias (12 meses)",
  "Consentimiento marketing",
  "Fecha consentimiento",
];

/**
 * Builds the CSV export (`20a` §2.5). Comma separator, CRLF line endings and
 * a UTF-8 BOM so Excel opens accents correctly. Dates are `YYYY-MM-DD` (UTC),
 * amounts use a dot decimal separator so any spreadsheet can parse them.
 *
 * @param segmentLabels Human labels per segment (Spanish copy lives here,
 *   not in the web app, because the file leaves the dashboard).
 */
export function buildCrmCsv(
  rows: CrmCsvRow[],
  currencyCode: string,
  segmentLabels: Record<CrmSegment, string>,
): string {
  const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
  const lines = [CRM_CSV_HEADER.map((h) => escapeCsvCell(h)).join(",")];
  for (const r of rows) {
    lines.push(
      [
        escapeCsvCell(r.name),
        escapeCsvCell(r.phoneNumber, false),
        escapeCsvCell(r.email ?? ""),
        escapeCsvCell(segmentLabels[r.segment]),
        String(r.visitCount),
        day(r.lastVisitAt),
        day(r.nextBookingAt),
        r.totalSpent.toFixed(2),
        escapeCsvCell(currencyCode),
        escapeCsvCell(r.tagNames.join(" | ")),
        day(r.createdAt),
        String(r.noShowCountLast12Months),
        r.marketingConsent ? "Sí" : "No",
        day(r.marketingConsentAt),
      ].join(","),
    );
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export const CRM_SEGMENT_CSV_LABELS: Record<CrmSegment, string> = {
  lost: "Perdido",
  at_risk: "En riesgo",
  vip: "VIP",
  recurring: "Recurrente",
  new: "Nuevo",
  occasional: "Ocasional",
  no_visits: "Sin visita",
};
