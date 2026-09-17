import type { Request } from "express";
import type { AuthenticatedOperator } from "@core-reservas/types";
import { UnauthorizedError } from "../errors/domain-error";

/**
 * Narrows `req.auth` (populated by `middleware/authenticate.ts`) to a
 * non-optional value, for use by any controller mounted behind
 * `authenticate` (and, where required, `authorize(...)`). Fails safe with
 * `401 UnauthorizedError` rather than throwing a raw `TypeError` if a
 * handler using this were ever reachable without `authenticate` having run
 * first — should not happen given the route wiring in `app.ts`/`routes/*`,
 * but this keeps the failure mode safe rather than a 500.
 */
export function getAuth(req: Request): AuthenticatedOperator {
  if (!req.auth) {
    throw new UnauthorizedError("Authentication required.");
  }
  return req.auth;
}
