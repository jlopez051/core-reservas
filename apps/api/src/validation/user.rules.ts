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

/** A name is valid if it has at least one non-whitespace character. */
export function isNonBlankName(name: string): boolean {
  return name.trim().length > 0;
}

export function isValidPhoneNumber(phoneNumber: string): boolean {
  return PHONE_PATTERN.test(phoneNumber);
}
