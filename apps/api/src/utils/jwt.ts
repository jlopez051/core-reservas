import jwt from "jsonwebtoken";
import type { AuthenticatedOperator, OperatorRole } from "@core-reservas/types";
import { assertProductionJwtSecret } from "../config/security-config";

/**
 * Operator session JWT helpers (Hito 5). A single JWT of fixed 8h lifetime
 * is used as the whole session mechanism — no refresh tokens, no token
 * blacklist (founder decision, see root CLAUDE.md section 4 and the Hito 5
 * task scope; rate-limiting/refresh-token hardening is a documented future
 * gap, not implemented here).
 *
 * The secret is read from `process.env.JWT_SECRET` at call time (not
 * module load time), so tests can set/override it before importing. Never
 * log the secret or a signed token — see root CLAUDE.md section 4.
 */

/** Payload encoded in the Operator session JWT. */
export interface OperatorJwtPayload {
  operatorId: string;
  tenantId: string;
  role: OperatorRole;
}

const TOKEN_TTL = "8h";

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length === 0) {
    throw new Error("JWT_SECRET environment variable is not set.");
  }
  // Hito 12 M2 (S-5): defense in depth behind the startup guard in `server.ts`.
  // In production a weak/example secret can neither sign nor verify, even if
  // some other entrypoint skipped the boot check. No-op outside production.
  assertProductionJwtSecret(process.env);
  return secret;
}

/**
 * Signs an 8-hour Operator session JWT.
 *
 * @param payload - `{ operatorId, tenantId, role }` to embed in the token.
 * @returns the signed JWT string.
 */
export function signOperatorToken(payload: OperatorJwtPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: TOKEN_TTL });
}

/**
 * Verifies and decodes an Operator session JWT.
 *
 * @param token - the raw JWT string (as read from the session cookie).
 * @returns the decoded {@link AuthenticatedOperator} payload.
 * @throws {@link Error} (a `jsonwebtoken` error, e.g. `TokenExpiredError` /
 *   `JsonWebTokenError`) if the token is missing, malformed, expired, or
 *   signed with a different secret. Callers (see `middleware/authenticate.ts`)
 *   are responsible for mapping this to a `401 UnauthorizedError`.
 */
export function verifyOperatorToken(token: string): AuthenticatedOperator {
  return verifyOperatorSession(token).claims;
}

/** A verified session token: its claims plus when it was issued. */
export interface VerifiedOperatorSession {
  claims: AuthenticatedOperator;
  /** `iat` claim, in seconds since epoch (set by `jsonwebtoken` on sign). */
  issuedAtSeconds: number;
}

/**
 * Same verification as {@link verifyOperatorToken}, also returning `iat`, so
 * `middleware/authenticate.ts` can reject tokens issued before
 * `Operator.sessionsValidFrom` (Hito 26a).
 *
 * @throws {@link Error} on any verification failure or a token without `iat`.
 */
export function verifyOperatorSession(token: string): VerifiedOperatorSession {
  const decoded = jwt.verify(token, getJwtSecret());
  if (typeof decoded === "string") {
    throw new Error("Unexpected JWT payload shape: expected an object, got a string.");
  }
  if (typeof decoded.iat !== "number") {
    throw new Error("Invalid JWT payload: 'iat' must be a number.");
  }
  return {
    claims: {
      operatorId: assertString(decoded["operatorId"], "operatorId"),
      tenantId: assertString(decoded["tenantId"], "tenantId"),
      role: assertRole(decoded["role"]),
    },
    issuedAtSeconds: decoded.iat,
  };
}

function assertString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Invalid JWT payload: '${field}' must be a non-empty string.`);
  }
  return value;
}

function assertRole(value: unknown): OperatorRole {
  if (value !== "TENANT_ADMIN" && value !== "TENANT_STAFF") {
    throw new Error("Invalid JWT payload: 'role' must be 'TENANT_ADMIN' or 'TENANT_STAFF'.");
  }
  return value;
}
