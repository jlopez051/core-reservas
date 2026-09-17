import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../errors/domain-error";
import { readSessionCookie } from "../utils/cookies";
import { verifyOperatorToken } from "../utils/jwt";

/**
 * Express middleware: verifies the Operator session JWT carried in the
 * `core_reservas_session` cookie (see `utils/cookies.ts`) and, on success,
 * populates `req.auth = { operatorId, tenantId, role }` (see the `Express.Request`
 * augmentation in `types/express.d.ts`) for downstream middleware/handlers.
 *
 * Missing cookie, malformed/expired/mis-signed JWT, or any other
 * verification failure all map to the same `401 UnauthorizedError` — no
 * detail about *why* verification failed is ever returned to the client or
 * logged (root CLAUDE.md section 4: never log a JWT).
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

  try {
    req.auth = verifyOperatorToken(token);
  } catch {
    next(new UnauthorizedError("Invalid or expired session."));
    return;
  }

  next();
}
