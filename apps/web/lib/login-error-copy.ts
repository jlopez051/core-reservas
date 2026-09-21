/**
 * User-facing copy for a failed `POST /api/auth/login` (Hito 12, M3).
 *
 * Pure so it can be tested without a browser. Two rules:
 * - `429` (the M2 login rate limit, `docs/hitos/12b_m2_prepilot_hardening.md`)
 *   gets its own message. The API answers ONE fixed body for every limited
 *   case (IP, identity, existing or unknown account), so this message cannot
 *   reveal whether the account exists — and must never say which limit fired.
 * - Everything else stays the same generic text as before (wrong tenant, wrong
 *   email, wrong password, inactive account: indistinguishable on purpose,
 *   root `CLAUDE.md` section 4).
 *
 * Copy WITHOUT Marketing sign-off, except the 429 sentence, which is the text
 * the founder/CEO specified for this task.
 */
export const LOGIN_RATE_LIMITED_MESSAGE = "Demasiados intentos. Espera unos minutos y vuelve a intentarlo.";
export const LOGIN_GENERIC_ERROR_MESSAGE = "No se pudo iniciar sesión. Verifica tus datos e inténtalo de nuevo.";

/** @param status - HTTP status of the non-OK login response. */
export function getLoginErrorMessage(status: number): string {
  return status === 429 ? LOGIN_RATE_LIMITED_MESSAGE : LOGIN_GENERIC_ERROR_MESSAGE;
}
