import type { AuthenticatedOperator } from "@core-reservas/types";
import { operatorRepository } from "../repositories/operator.repository";
import { tenantRepository } from "../repositories/tenant.repository";
import { UnauthorizedError } from "../errors/domain-error";
import { verifyPassword } from "../utils/password";
import { signOperatorToken } from "../utils/jwt";
import type { LoginInput } from "../schemas/auth.schema";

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
};

/** A single generic 401 used for every login failure mode — see class-level
 * doc comment on why the message never varies. */
function invalidCredentials(): UnauthorizedError {
  return new UnauthorizedError("Invalid email or password.");
}
