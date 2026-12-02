import type { AuthenticatedOperator } from "@core-reservas/types";
import { operatorRepository } from "../repositories/operator.repository";
import { tenantRepository } from "../repositories/tenant.repository";
import { ForbiddenError, UnauthorizedError, ValidationError } from "../errors/domain-error";
import { hashPassword, verifyPassword } from "../utils/password";
import { signOperatorToken } from "../utils/jwt";
import type { ChangePasswordInput, LoginInput } from "../schemas/auth.schema";
import { isValidPassword } from "../validation/operator.rules";
import { isSessionIssuedAfterCutoff, sessionCutoff } from "../validation/session.rules";
import { isLockedDemoAccount, parseLockedDemoEmails } from "../validation/demo-accounts.rules";

/** Result of a successful login: the signed session JWT plus the decoded
 * payload it carries (so the controller doesn't have to re-verify the
 * token it just signed to know what to log/return). */
export interface LoginResult {
  token: string;
  auth: AuthenticatedOperator;
}

/**
 * Business logic for `/api/auth/*` (Hito 5). Framework-agnostic: knows
 * nothing about Express, HTTP status codes, or cookies — the controller
 * (`auth.controller.ts`) sets the session cookie from `LoginResult.token`.
 *
 * `login` deliberately collapses every failure mode — unknown
 * `tenantSlug`, unknown `email` within that tenant, inactive `Operator`,
 * or wrong `password` — into the SAME generic `401 UnauthorizedError`
 * message. This is intentional (root CLAUDE.md section 4 + Hito 5 task
 * scope): revealing which check failed would let a caller enumerate valid
 * tenant slugs / emails.
 */
export const authService = {
  async login(input: LoginInput): Promise<LoginResult> {
    const tenant = await tenantRepository.findBySlug(input.tenantSlug);
    if (!tenant || !tenant.isActive) {
      throw invalidCredentials();
    }

    const operator = await operatorRepository.findByTenantAndEmail(tenant.id, input.email);
    if (!operator || !operator.isActive) {
      throw invalidCredentials();
    }

    const passwordMatches = await verifyPassword(input.password, operator.passwordHash);
    if (!passwordMatches) {
      throw invalidCredentials();
    }

    const auth: AuthenticatedOperator = {
      operatorId: operator.id,
      tenantId: operator.tenantId,
      role: operator.role,
    };

    return { token: signOperatorToken(auth), auth };
  },

  /**
   * Re-checks a verified session JWT against the database (Hito 26a, gate
   * 4.3): the operator must still exist, be active, belong to the same
   * active tenant, and the token must be issued after
   * `Operator.sessionsValidFrom`. The role comes from the database, so a role
   * change applies on the next request.
   *
   * @param claims - Claims of a token whose signature and expiry are already verified.
   * @param issuedAtSeconds - The token's `iat`.
   * @returns The current identity, or `null` when the session must be rejected.
   */
  async resolveSession(claims: AuthenticatedOperator, issuedAtSeconds: number): Promise<AuthenticatedOperator | null> {
    const state = await operatorRepository.findSessionState(claims.operatorId);
    if (
      !state ||
      !state.isActive ||
      !state.tenantIsActive ||
      state.tenantId !== claims.tenantId ||
      !isSessionIssuedAfterCutoff(issuedAtSeconds, state.sessionsValidFrom)
    ) {
      return null;
    }
    return { operatorId: claims.operatorId, tenantId: state.tenantId, role: state.role };
  },

  /**
   * Changes the acting operator's own password (Hito 26a). Requires the
   * current one, closes every other session (`sessionsValidFrom`) and returns
   * a fresh token for the session that made the change.
   *
   * @throws {ValidationError} if the current password is wrong, or the new one
   *   is too short or equal to the current one.
   * @throws {UnauthorizedError} if the operator no longer exists or is inactive.
   * @throws {ForbiddenError} if the operator is a locked demo account (`DEMO_LOCKED_EMAILS`).
   */
  async changePassword(auth: AuthenticatedOperator, input: ChangePasswordInput): Promise<LoginResult> {
    const operator = await operatorRepository.findById(auth.operatorId);
    if (!operator || !operator.isActive || operator.tenantId !== auth.tenantId) {
      throw new UnauthorizedError("Authentication required.");
    }
    // Public demo (2026-10-26): the published demo accounts keep their password.
    if (isLockedDemoAccount(operator.email, parseLockedDemoEmails(process.env.DEMO_LOCKED_EMAILS))) {
      throw new ForbiddenError("Las cuentas de demostración no pueden cambiar la contraseña.");
    }
    if (!(await verifyPassword(input.currentPassword, operator.passwordHash))) {
      throw new ValidationError("La contraseña actual no es correcta.");
    }
    if (!isValidPassword(input.newPassword)) {
      throw new ValidationError("La nueva contraseña debe tener al menos 8 caracteres.");
    }
    if (input.newPassword === input.currentPassword) {
      throw new ValidationError("La nueva contraseña debe ser distinta de la actual.");
    }

    await operatorRepository.update(auth.tenantId, auth.operatorId, {
      passwordHash: await hashPassword(input.newPassword),
      sessionsValidFrom: sessionCutoff(new Date()),
    });

    const fresh: AuthenticatedOperator = { operatorId: operator.id, tenantId: operator.tenantId, role: operator.role };
    return { token: signOperatorToken(fresh), auth: fresh };
  },
};

/** A single generic 401 used for every login failure mode — see class-level
 * doc comment on why the message never varies. */
function invalidCredentials(): UnauthorizedError {
  return new UnauthorizedError("Invalid email or password.");
}
