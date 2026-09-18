/**
 * Client-side email FORMAT check for the public portal's optional email
 * field (Hito 9, Fase B). Deliberately the SAME pattern the backend's
 * `z.string().email()` uses (`apps/api/src/schemas/public-booking.schema.ts`,
 * Zod 4.6.5 — copied from `node_modules/zod/v4/core/regexes.js#email`, the
 * default `z.string().email()` pattern): if the client were more permissive
 * than the server, a customer could fill a value the UI accepts and the API
 * rejects with `400`, which the funnel treats as "your slot is invalid" and
 * sends them back to Paso 2 — a confusing dead end for an OPTIONAL field.
 *
 * Not imported from `zod` on purpose: pulling Zod's runtime into the
 * anonymous mobile portal bundle just to run one regex is not worth the KB.
 * If the backend's Zod is ever upgraded, re-check this pattern against
 * `regexes.email` (a drift only makes the UI stricter or looser than the
 * server for exotic addresses; the server stays the source of truth).
 */
const EMAIL_PATTERN = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;

/** `true` when `value` (already trimmed by the caller) is a well-formed email. */
export function isValidEmailFormat(value: string): boolean {
  return EMAIL_PATTERN.test(value);
}
