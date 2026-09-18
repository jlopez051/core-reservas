/**
 * Shared, pure (no I/O) helpers for every HTML email template in
 * `infrastructure/email/templates/`. Extracted in Hito 9, Fase A from
 * `templates/new-booking-pending.template.ts` (Hito 8, Fase 4), which
 * defined both functions locally — the CTO memo for Hito 9
 * (`docs/hitos/cto-memo-hito9-blueprint-architecture.md`, Finding point 2)
 * flagged this as "a small opportunity for non-duplication" once two more
 * templates needed the exact same logic. Behavior is byte-identical to the
 * original inline versions; this is a pure extraction, not a rewrite.
 */

/**
 * Formats `startTime` in `timezone` (the owning `Tenant`'s IANA zone),
 * Spanish long form (e.g. `"miércoles, 18 de septiembre de 2026, 10:30"`),
 * so the reader sees the booking's LOCAL time, not the server's/UTC.
 *
 * Falls back to the raw ISO string if `timezone` turns out to be an
 * invalid IANA name (defense in depth — `Tenant.timezone` is free-text in
 * `prisma/schema.prisma`, not validated against the IANA database at
 * write time) rather than throwing and losing the whole notification.
 */
export function formatBookingStartTime(startTime: Date, timezone: string): string {
  try {
    const formatted = new Intl.DateTimeFormat("es-ES", {
      timeZone: timezone,
      dateStyle: "full",
      timeStyle: "short",
    }).format(startTime);
    return `${formatted} (${timezone})`;
  } catch {
    return startTime.toISOString();
  }
}

/** Escapes the 5 HTML-significant characters. Required, not defensive
 * theater, for any value that ultimately originates from public,
 * unauthenticated input (e.g. the portal's `POST .../bookings` body — see
 * `services/public-booking.service.ts`): without it, a value like
 * `<img src=x onerror=...>` would be interpreted as markup by the
 * recipient's email client. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
