import type { NextFunction, Request, Response } from "express";
import type { OperatorRole } from "@core-reservas/types";
import { ForbiddenError, UnauthorizedError } from "../errors/domain-error";

/**
 * Express middleware factory: restricts a route to Operators whose
 * `req.auth.role` (populated by `middleware/authenticate.ts`) is one of
 * the given roles.
 *
 * Must run AFTER `authenticate` in the middleware chain. If `req.auth` is
 * missing (i.e. `authenticate` was skipped or failed to short-circuit),
 * this fails safe with `401 UnauthorizedError` rather than assuming
 * authorization passed.
 *
 * @param roles - the `OperatorRole`s allowed to proceed.
 */
export function authorize(...roles: OperatorRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new UnauthorizedError("Authentication required."));
      return;
    }

    if (!roles.includes(req.auth.role)) {
      next(new ForbiddenError("You do not have permission to perform this action."));
      return;
    }

    next();
  };
}
