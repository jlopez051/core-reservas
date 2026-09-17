import bcrypt from "bcrypt";

/**
 * Password hashing helpers for `Operator.passwordHash` (Hito 5).
 *
 * Uses `bcrypt` (approved dependency, see root CLAUDE.md section 4 / Hito 5
 * task scope). The native addon compiled and ran successfully in this
 * environment (verified with a direct hash/compare round-trip before
 * wiring it in) — no fallback to `bcryptjs` was needed.
 *
 * Never log a raw password or a `passwordHash` value (root CLAUDE.md
 * section 4).
 */

/** Bcrypt cost factor. 12 is a reasonable modern default (higher than the
 * library's own default of 10) without making local dev logins noticeably
 * slow. */
const SALT_ROUNDS = 12;

/**
 * Hashes a plaintext password for storage in `Operator.passwordHash`.
 *
 * @param plainTextPassword - the raw password as submitted by the client.
 * @returns the bcrypt hash to persist.
 */
export function hashPassword(plainTextPassword: string): Promise<string> {
  return bcrypt.hash(plainTextPassword, SALT_ROUNDS);
}

/**
 * Verifies a plaintext password against a stored bcrypt hash.
 *
 * @param plainTextPassword - the raw password as submitted by the client.
 * @param passwordHash - the stored `Operator.passwordHash` value.
 * @returns `true` if the password matches the hash, `false` otherwise.
 */
export function verifyPassword(plainTextPassword: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(plainTextPassword, passwordHash);
}
