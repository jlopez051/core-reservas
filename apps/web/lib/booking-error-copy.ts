/**
 * Curated copy for every booking-submission failure the public portal can
 * hit, mapped strictly by `error.code` — NEVER by rendering `error.message`
 * directly (root rule, `docs/hitos/08c_fase3_marketing_strategy.md` section
 * 3: at least one real backend message is in English and leaks an internal
 * `resourceId`, e.g. `"Resource '3f9a...' already has a booking overlapping
 * this time range."` — unacceptable to show a client). This is the single
 * translation boundary between `apps/api`'s `error.code`s and the
 * Spanish-language client copy already approved by Marketing.
 *
 * Table source: `08c` section 3 (copy) + `08d` section 10 (visual
 * treatment — banner tone, recovery-button level, whether form data is
 * preserved). `recovery` drives which button level `components/public/error-banner.tsx`
 * renders (see `08d` section 10.1): `"primary"` = same brand-colored CTA
 * ("Reintentar" only, for network/5xx); `"secondary"` = neutral outline
 * button that discards a prior choice (`CONFLICT`, `VALIDATION_ERROR`,
 * `NOT_FOUND`); `"tertiary"` = plain-text dismiss only (limit/rate errors,
 * "Entendido").
 */
export type BookingErrorCode =
  | "CONFLICT"
  | "PENDING_LIMIT_REACHED"
  | "DAILY_LIMIT_REACHED"
  | "RATE_LIMITED"
  | "VALIDATION_ERROR"
  | "OUTSIDE_BUSINESS_HOURS"
  | "BOOKING_TOO_FAR_AHEAD"
  | "RESOURCE_UNAVAILABLE"
  | "SERVICE_NOT_OFFERED"
  | "NOT_FOUND"
  | "NETWORK_ERROR"
  | "UNKNOWN";

export type ErrorRecoveryLevel = "primary" | "secondary" | "tertiary";

export interface BookingErrorCopy {
  title: string;
  body: string;
  /** `null` when there is no case-specific action beyond dismissing. */
  actionLabel: string | null;
  recovery: ErrorRecoveryLevel;
  /** Whether the banner uses the full "real error" red treatment
   * (`border-left: --destructive`) vs. the atenuated one (`--ink-muted`)
   * reserved for the client's OWN limits, not a system failure — `08d`
   * section 10.3. */
  severity: "error" | "attenuated";
}

// Hito 13, `docs/hitos/13b_copy_signoff.md` section 4.1: "siga libre" was exactly the real-time
// availability claim `08c` section 0 prohibits ("no existe un endpoint de huecos libres... el copy
// nunca dice 'libre'"), and a promise the system cannot keep after a network failure. Fixes
// NETWORK_ERROR and UNKNOWN too (both alias this same constant).
const DEFAULT_COPY: BookingErrorCopy = {
  title: "No hemos podido enviar tu solicitud.",
  body: "Tu solicitud no ha llegado a enviarse. Vuelve a intentarlo — no hace falta que rellenes el formulario de nuevo.",
  actionLabel: "Reintentar",
  recovery: "primary",
  severity: "error",
};

const BOOKING_ERROR_COPY: Record<BookingErrorCode, BookingErrorCopy> = {
  CONFLICT: {
    title: "Justo se han adelantado.",
    // Hito 13, `13b_copy_signoff.md` section 4.2: "ha reservado" implied a CONFIRMED state the system
    // never verified — a 409 fires against ANY active Booking of the same Resource, including another
    // customer's own PENDING request. "ha solicitado" is the honest, verifiable description.
    body: "Alguien ha solicitado este horario segundos antes que tú. Elige otro y sigue tu solicitud — no se ha perdido nada de lo demás.",
    actionLabel: "Elegir otro horario",
    recovery: "secondary",
    severity: "error",
  },
  PENDING_LIMIT_REACHED: {
    title: "Ya tienes solicitudes esperando respuesta.",
    body: "Tienes solicitudes pendientes de confirmación con este negocio. En cuanto confirmen o rechacen alguna, podrás enviar una nueva.",
    actionLabel: "Entendido",
    recovery: "tertiary",
    severity: "attenuated",
  },
  DAILY_LIMIT_REACHED: {
    title: "Demasiadas solicitudes por hoy.",
    body: "Por tu seguridad y la del negocio, limitamos cuántas solicitudes puede enviar el mismo teléfono en un día. Puedes volver a intentarlo mañana.",
    actionLabel: "Entendido",
    recovery: "tertiary",
    severity: "attenuated",
  },
  RATE_LIMITED: {
    title: "Un momento, por favor.",
    body: "Hemos detectado muchos intentos seguidos desde tu conexión. Espera unos minutos y vuelve a intentarlo.",
    actionLabel: "Entendido",
    recovery: "tertiary",
    severity: "attenuated",
  },
  VALIDATION_ERROR: {
    title: "Ese horario ya ha pasado.",
    body: "Ha pasado algo de tiempo desde que lo elegiste. Elige un horario nuevo para continuar.",
    actionLabel: "Elegir otro horario",
    recovery: "secondary",
    severity: "error",
  },
  // Hito 9 fix (`09h`, server rejects public requests outside `Tenant.businessHours`).
  // Title APPROVED by the founder (2026-09-18) - unchanged. Body SIGNED by Marketing,
  // `docs/hitos/13b_copy_signoff.md` section 2 (a small clarity fix: "Elige otra" ->
  // "Elige otro horario", naming what the button right below actually says).
  OUTSIDE_BUSINESS_HOURS: {
    title: "Ese horario queda fuera del horario del negocio.",
    body: "El negocio no acepta solicitudes a esa hora; puede que su horario haya cambiado desde que la elegiste. Elige otro horario y sigue con tu solicitud — tus datos no se han perdido.",
    actionLabel: "Elegir otro horario",
    recovery: "secondary",
    severity: "error",
  },
  // Hito 12 M2 (F-1, server rejects public requests beyond
  // `PUBLIC_BOOKING_MAX_ADVANCE_DAYS`). Title unchanged (already honest, no gate). Body
  // SIGNED by Marketing, `docs/hitos/13b_copy_signoff.md` section 3 (names the real
  // cause - the DATE, not the hour of day). The body deliberately does NOT hardcode
  // "14 días": the limit is configurable per deployment and the API does not send it.
  BOOKING_TOO_FAR_AHEAD: {
    title: "Todavía no aceptamos solicitudes para esa fecha.",
    body: "El negocio solo acepta solicitudes con unos días de antelación. Elige una fecha más próxima y sigue con tu solicitud — tus datos no se han perdido.",
    // Hito 13 M6: `13b` left this as "Elegir otro horario" but flagged it explicitly
    // ("en cuanto el Paso 2 de M6 incluya también el selector de día... considerar
    // cambiar el label a 'Elegir otra fecha'") as a decision for whoever built that UI.
    // M6 builds it (`step2-schedule.tsx`'s day `<input type="date">`), and the recovery
    // button leads back to that exact step - "fecha" now names the real action; SIN
    // FIRMA DE MARKETING (this label change specifically; title and body ARE signed).
    actionLabel: "Elegir otra fecha",
    recovery: "secondary",
    severity: "error",
  },
  // Hito 21c. SIN FIRMA DE MARKETING. Never says why (a time off is private to the business).
  RESOURCE_UNAVAILABLE: {
    title: "Esa hora no está disponible.",
    body: "No se puede reservar a esa hora con la opción elegida. Elige otro horario y sigue con tu solicitud — tus datos no se han perdido.",
    actionLabel: "Elegir otro horario",
    recovery: "secondary",
    severity: "error",
  },
  // Hito 21c. SIN FIRMA DE MARKETING.
  SERVICE_NOT_OFFERED: {
    title: "Esa opción ya no ofrece este servicio.",
    body: "El negocio ha cambiado quién presta este servicio. Vuelve a elegir y sigue con tu solicitud — tus datos no se han perdido.",
    actionLabel: "Volver a elegir",
    recovery: "secondary",
    severity: "error",
  },
  NOT_FOUND: {
    title: "Este servicio ya no está disponible.",
    body: "El negocio ha actualizado su lista de servicios. Vuelve a elegir uno para continuar.",
    actionLabel: "Ver servicios",
    recovery: "secondary",
    severity: "error",
  },
  NETWORK_ERROR: DEFAULT_COPY,
  UNKNOWN: DEFAULT_COPY,
};

/** Looks up the curated copy for a raw `error.code` string from
 * `ApiRequestError` (`lib/api-client.ts`). Any code this table doesn't
 * recognize falls back to the generic network/5xx copy — never a blank
 * screen, never the raw backend message. */
export function getBookingErrorCopy(code: string): BookingErrorCopy {
  return (BOOKING_ERROR_COPY as Record<string, BookingErrorCopy>)[code] ?? DEFAULT_COPY;
}
