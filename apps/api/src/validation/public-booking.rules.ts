/**
 * Pure, framework-agnostic validation rules for the PUBLIC booking-write
 * endpoint (Hito 8, Fase 2 — `POST /api/public/tenants/:slug/bookings`).
 *
 * Deliberately NOT added to `src/validation/booking.rules.ts`: that file is
 * shared by the internal Operator-facing `Booking` mutations
 * (`booking.schema.ts` / `booking.service.ts`), which must NOT acquire the
 * clock-tolerance restriction below — an `Operator` creating/backdating a
 * booking on behalf of a client is a different trust boundary than an
 * anonymous public request (see the CTO memo for Hito 8 Fase 2, "Números
 * exactos").
 */

/** How far in the past a public request's `startTime` may still be,
 * expressed in milliseconds. Accounts for client clock skew and network
 * latency for a genuine last-second submission — NOT a general grace
 * period for stale bookings. */
export const CLOCK_TOLERANCE_MS = 5 * 60 * 1000;

/**
 * A public booking request's `startTime` is acceptable only if it is not
 * further in the past than {@link CLOCK_TOLERANCE_MS}. Strictly in the
 * future is always accepted; exactly `now` is accepted; `now - 5min` is the
 * boundary (accepted); anything older is rejected.
 *
 * Deliberately checked OUTSIDE of the Zod schema (`schemas/public-booking.schema.ts`):
 * `middleware/validate.ts#validateBody` wraps every Zod issue message with a
 * generic `"Invalid request body: <path>: <message>"` prefix, which would
 * make it impossible to return the byte-exact `VALIDATION_ERROR` copy this
 * endpoint's contract requires. `services/public-booking.service.ts` calls
 * this pure predicate directly and throws its own `ValidationError` with
 * the exact required message instead — same "pure rule, per-layer message"
 * split already used by `isEndAfterStart` in `booking.rules.ts` (shared
 * logic, but the schema and the service format their own error text).
 *
 * @param startTime - the requested booking start time.
 * @param now - injectable for tests; defaults to the real current time.
 */
export function isNotBeforeClockTolerance(startTime: Date, now: Date = new Date()): boolean {
  return startTime.getTime() >= now.getTime() - CLOCK_TOLERANCE_MS;
}

/**
 * Honeypot predicate (Hito 8 Fase 2, appsec finding F1). `website` must
 * always be declared as `z.unknown().optional()` in the Zod schema — NEVER
 * a strict type/length — so a filled-in value never fails schema
 * validation with a `400` before this check can run. A human never fills
 * this field (hidden, no default value): ANY non-empty content is treated
 * as bot signal, INCLUDING non-string values (e.g. the number `123`, the
 * boolean `true`, or an array/object), per the CTO memo's "Comparación del
 * honeypot" section.
 *
 * `undefined`/`null` (the field omitted entirely) and the empty/whitespace
 * string (`""`, `"   "`) are treated as "not filled". The empty string
 * matters as much as `undefined`/`null` in practice: the future Fase 3
 * frontend will almost certainly render `website` as a React-controlled
 * `<input>` initialized to `""`, so a genuine human submission — the field
 * stays untouched, as intended, since it's hidden — arrives as
 * `website: ""`, NOT `website: undefined`. Any non-string value that is
 * present (number, boolean, array, object) is treated as filled without
 * needing serialization, since a real `<input>` can never produce one of
 * those.
 *
 * Fast-follow history (appsec SECOND PASS, finding SP2): an earlier
 * revision serialized with `JSON.stringify` instead of `String(...)` to
 * fix `website: []`/`{}` slipping past the check (`String([])` is `""`
 * and `String({})` is `"[object Object]"`, so only the array case
 * previously evaded detection). That fix over-corrected: `JSON.stringify("")`
 * is the two-character string `'""'` (the quotes are literal characters),
 * not an empty string, so it made every legitimate `website: ""` submission
 * — i.e. every real booking once Fase 3 ships — trip the honeypot and
 * silently no-op instead of creating the booking. The type-based check
 * below fixes both cases at once: strings are trimmed and length-checked
 * (so `""`/`"   "` are "not filled" and any real text is "filled"), and
 * any other present value is unconditionally "filled".
 *
 * @param website - the raw, unknown-typed `website` field from the request body.
 */
export function isHoneypotFilled(website: unknown): boolean {
  if (website === undefined || website === null) {
    return false;
  }
  if (typeof website === "string") {
    return website.trim().length > 0;
  }
  return true;
}

/**
 * Whether a public booking should record marketing consent (Hito 20f, A3):
 * only when the customer explicitly ticked the box and the `User` does not
 * already have it. An unticked or absent box never withdraws consent;
 * withdrawing happens from the dashboard (and, later, an unsubscribe link).
 */
export function shouldRecordMarketingConsent(requested: boolean | undefined, current: boolean): boolean {
  return requested === true && !current;
}
