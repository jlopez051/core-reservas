/**
 * Pure rules for Operator session revocation (Hito 26a).
 *
 * A session JWT carries `iat` in whole seconds, so the cut-off stored in
 * `Operator.sessionsValidFrom` is floored to the second: the token signed
 * right after a password change (same second) stays valid, and every token
 * signed in an earlier second is rejected.
 */

/** Cut-off to store when sessions must be revoked at `now`. */
export function sessionCutoff(now: Date): Date {
  return new Date(Math.floor(now.getTime() / 1000) * 1000);
}

/**
 * Whether a token issued at `issuedAtSeconds` is still accepted.
 *
 * @param issuedAtSeconds - The token's `iat` (seconds since epoch).
 * @param sessionsValidFrom - The operator's cut-off, or `null` for none.
 */
export function isSessionIssuedAfterCutoff(issuedAtSeconds: number, sessionsValidFrom: Date | null): boolean {
  if (sessionsValidFrom === null) {
    return true;
  }
  return issuedAtSeconds * 1000 >= sessionsValidFrom.getTime();
}
