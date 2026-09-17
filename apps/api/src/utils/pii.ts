/**
 * PII-masking helpers (root CLAUDE.md, section 4: phone numbers must never
 * be logged or printed in plain text). These are display/logging helpers
 * only — never use the masked output for lookups or comparisons, and never
 * pass a raw phone number to `console.*`/logging without masking it first.
 */

/** Number of leading characters kept visible (e.g. `+34600` — country code
 * plus a few leading digits). */
const VISIBLE_PREFIX_LENGTH = 6;

/** Number of trailing digits kept visible. */
const VISIBLE_SUFFIX_LENGTH = 3;

/**
 * Masks a phone number for safe logging/display: keeps the leading prefix
 * (country code + first digits) and the last 3 digits, masking everything
 * in between with `*`.
 *
 * Example: `+34600000123` -> `+34600***123`.
 *
 * For strings too short to keep both a 6-char prefix and a 3-char suffix
 * without overlapping, falls back to keeping only the last 3 characters
 * visible (or fewer, for very short input) and masking the rest — it never
 * reveals more of the number than the happy-path format does.
 *
 * @param phone - the raw phone number (E.164-ish or local format).
 * @returns the masked phone number, safe to log.
 */
export function maskPhoneNumber(phone: string): string {
  if (phone.length <= VISIBLE_PREFIX_LENGTH + VISIBLE_SUFFIX_LENGTH) {
    const suffixLength = Math.min(VISIBLE_SUFFIX_LENGTH, Math.floor(phone.length / 2));
    const suffix = suffixLength > 0 ? phone.slice(-suffixLength) : "";
    const maskedLength = phone.length - suffix.length;
    return "*".repeat(maskedLength) + suffix;
  }

  const prefix = phone.slice(0, VISIBLE_PREFIX_LENGTH);
  const suffix = phone.slice(-VISIBLE_SUFFIX_LENGTH);
  const maskedLength = phone.length - VISIBLE_PREFIX_LENGTH - VISIBLE_SUFFIX_LENGTH;

  return prefix + "*".repeat(maskedLength) + suffix;
}
