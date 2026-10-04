import type { NextFunction, Request, Response } from "express";
import type { AuthenticatedOperator } from "@core-reservas/types";
import { UnauthorizedError } from "../errors/domain-error";
import { authService } from "../services/auth.service";
import { readSessionCookie } from "../utils/cookies";
import { verifyOperatorSession, type VerifiedOperatorSession } from "../utils/jwt";

/**
 * Express middleware: verifies the Operator session JWT carried in the
 * `core_reservas_session` cookie (see `utils/cookies.ts`) and, on success,
 * populates `req.auth = { operatorId, tenantId, role }` (see the `Express.Request`
 * augmentation in `types/express.d.ts`) for downstream middleware/handlers.
 *
 * Hito 26a (gate 4.3 approved by the founder on 2026-10-04): a valid
 * signature is no longer enough. Every request also re-checks the operator
 * in the database (`authService.resolveSession`): deactivated operators,
 * inactive tenants and tokens issued before a password change are rejected
 * at once instead of living until the 8 h expiry, and `role` comes from the
 * database. Cost: one primary-key lookup per authenticated request.
 *
 * Missing cookie, malformed/expired/mis-signed JWT, or a revoked session all
 * map to the same `401 UnauthorizedError` — no detail about *why* is ever
 * returned to the client or logged (root CLAUDE.md section 4: never log a
 * JWT). A database failure is passed on as-is (`500`), not turned into a 401.
 *
 * Must run before `authorize(...)` on any protected route — `authorize`
 * assumes `req.auth` is already populated.
 */
export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const token = readSessionCookie(req);
  if (!token) {
    next(new UnauthorizedError("Authentication required."));
    return;
  }

  let session: VerifiedOperatorSession;
  try {
    session = verifyOperatorSession(token);
  } catch {
    next(new UnauthorizedError("Invalid or expired session."));
    return;
  }

  authService
    .resolveSession(session.claims, session.issuedAtSeconds)
    .then((auth: AuthenticatedOperator | null) => {
      if (!auth) {
        next(new UnauthorizedError("Invalid or expired session."));
        return;
      }
      req.auth = auth;
      next();
    })
    .catch(next);
}
