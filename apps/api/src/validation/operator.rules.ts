/**
 * Pure, framework-agnostic validation rules for the `Operator` domain
 * entity (Hito 5).
 *
 * Shared by the Zod request DTO schemas (`src/schemas/operator.schema.ts`
 * and `src/schemas/auth.schema.ts`, fast-fail HTTP-layer validation) and by
 * `operator.service.ts` / `auth.service.ts` (defense in depth: the same
 * business rules hold for any caller, not only HTTP requests that went
 * through Zod first).
 */

/** Basic structural email check (not a full RFC 5322 validator — see root
 * CLAUDE.md, section 5 on keeping domain checks basic/structural rather
 * than a full domain model, same approach as `tenant.rules.ts`'s hex-color
 * check). */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Minimum length for an `Operator` password. Intentionally simple (length
 * only, no composition rules) — out of scope to build a full password
 * policy for this hito. */
const MIN_PASSWORD_LENGTH = 8;

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email);
}

export function isValidPassword(password: string): boolean {
  return password.length >= MIN_PASSWORD_LENGTH;
}
