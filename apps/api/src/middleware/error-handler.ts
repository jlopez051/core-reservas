import type { NextFunction, Request, Response } from "express";
import type { ApiErrorResponse } from "@core-reservas/types";
import { DomainError } from "../errors/domain-error";

/**
 * Global Express error handler (see root CLAUDE.md, section 5: no generic
 * `console.log` for production errors, always return a standardized HTTP
 * response). This is a generic error-formatting boundary, not an
 * authentication/authorization/security middleware.
 *
 * Known {@link DomainError} subclasses (thrown by services, e.g. not-found
 * or duplicate-slug conflicts) are mapped to their declared HTTP status
 * code and error code. Anything else is treated as unexpected and reported
 * as a generic 500, without leaking internal error details to the client.
 *
 * Registered last in `app.ts` so Express routes any `next(err)` call, or
 * any synchronous throw inside a route handler, here.
 *
 * @param err - the error thrown/forwarded by a controller or service.
 * @param _req - unused Express request.
 * @param res - Express response used to send the standardized error body.
 * @param _next - unused, but required so Express identifies this as
 *   error-handling middleware (4-argument signature).
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response<ApiErrorResponse>,
  _next: NextFunction,
): void {
  logError(err);

  if (err instanceof DomainError) {
    const body: ApiErrorResponse = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
      },
    };
    res.status(err.statusCode).json(body);
    return;
  }

  const body: ApiErrorResponse = {
    success: false,
    error: {
      code: "INTERNAL_ERROR",
      message: "An unexpected error occurred.",
    },
  };
  res.status(500).json(body);
}

/**
 * Structured error logging boundary. Deliberately not `console.log`:
 * centralizing this call means swapping in a real logger later (and never
 * logging PII such as phone numbers, per root CLAUDE.md section 4) touches
 * one place.
 */
function logError(err: unknown): void {
  const message = err instanceof Error ? err.message : "Unknown error";
  console.error(`[api] Unhandled error: ${message}`);
}
