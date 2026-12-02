/**
 * Pure rules for the public demo deployment (portfolio demo, approved by the
 * founder on 2026-10-26, gate 4.3).
 *
 * The demo publishes the credentials of the Estudio Olivo operators so anyone
 * can try the dashboard. `DEMO_LOCKED_EMAILS` lists those accounts; they
 * cannot change their password, so one visitor cannot lock the rest out until
 * the nightly reset. Unset or empty means no account is locked (every other
 * environment behaves exactly as before).
 */

/**
 * Parses `DEMO_LOCKED_EMAILS`: a comma-separated list of operator emails.
 * Entries are trimmed and lower-cased; empty entries are ignored.
 *
 * @param raw - The raw environment value (may be `undefined`).
 * @returns The set of locked emails (empty when unset).
 */
export function parseLockedDemoEmails(raw: string | undefined): ReadonlySet<string> {
  if (!raw) {
    return new Set();
  }
  return new Set(
    raw
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter((entry) => entry.length > 0),
  );
}

/**
 * Whether an operator email belongs to a locked demo account.
 *
 * @param email - The operator's stored email.
 * @param locked - Result of {@link parseLockedDemoEmails}.
 */
export function isLockedDemoAccount(email: string, locked: ReadonlySet<string>): boolean {
  return locked.has(email.trim().toLowerCase());
}
