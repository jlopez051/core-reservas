/**
 * Pure, framework-agnostic validation rules for the `User` domain entity.
 *
 * Shared by the Zod request DTO schema (`src/schemas/user.schema.ts`,
 * fast-fail HTTP-layer validation) and by `user.service.ts` (defense in
 * depth: the service enforces the same business rules for any caller, not
 * only HTTP requests that went through Zod first).
 */

/** Matches E.164-ish phone numbers: optional leading `+`, 6-15 digits.
 * Intentionally permissive (no country-specific rules) — see root
 * CLAUDE.md, section 5 on keeping domain checks basic/structural rather
 * than a full domain model. */
const PHONE_PATTERN = /^\+?[0-9]{6,15}$/;

/** Deliberately simple structural check (`local@domain.tld`), same
 * "basic/structural, not a full domain model" philosophy as
 * {@link PHONE_PATTERN} (root CLAUDE.md, section 5) — the real format
 * enforcement for HTTP requests is Zod's `z.string().email()` at the
 * schema layer (`schemas/public-booking.schema.ts`,
 * `schemas/user.schema.ts`); this is only the service-layer defense-in-depth
 * re-check, same role `isValidPhoneNumber` already plays for `phoneNumber`. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A name is valid if it has at least one non-whitespace character. */
export function isNonBlankName(name: string): boolean {
  return name.trim().length > 0;
}

export function isValidPhoneNumber(phoneNumber: string): boolean {
  return PHONE_PATTERN.test(phoneNumber);
}

/** `User.email` (Hito 9, Fase A) — optional everywhere it is accepted; this
 * only validates the FORMAT of a value that is actually present. Callers
 * decide separately whether `undefined`/`null` is acceptable (it always is
 * — email is a nullable third datum, never a required field, see
 * `docs/hitos/cto-memo-hito9-blueprint-architecture.md`). */
export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email);
}
