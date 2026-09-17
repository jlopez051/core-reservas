/**
 * Domain-level errors.
 *
 * Services throw these instead of generic `Error`s so the global error
 * handler (`src/middleware/error-handler.ts`) can map them to the correct
 * HTTP status code and a standardized `ApiErrorResponse` body, without the
 * service layer knowing anything about Express or HTTP.
 */

/** Base class for all domain errors. Carries the HTTP status + error code
 * that the error handler should use when serializing the response. */
export abstract class DomainError extends Error {
  abstract readonly statusCode: number;
  abstract readonly code: string;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** Thrown when a requested entity does not exist. Maps to HTTP 404. */
export class NotFoundError extends DomainError {
  readonly statusCode = 404;
  readonly code = "NOT_FOUND";
}

/** Thrown when a request conflicts with existing state (e.g. duplicate
 * unique field). Maps to HTTP 409. */
export class ConflictError extends DomainError {
  readonly statusCode = 409;
  readonly code = "CONFLICT";
}

/** Thrown when input fails a business-rule validation performed by the
 * service layer (as opposed to DTO shape validation, which is rejected
 * earlier by the Zod-based request middleware). Maps to HTTP 400. */
export class ValidationError extends DomainError {
  readonly statusCode = 400;
  readonly code = "VALIDATION_ERROR";
}

/** Thrown when a request has no (or an invalid/expired) credential —
 * missing/invalid JWT cookie, missing/invalid `X-Platform-Key` header.
 * Maps to HTTP 401. See `middleware/authenticate.ts` and
 * `middleware/platform-auth.ts`. */
export class UnauthorizedError extends DomainError {
  readonly statusCode = 401;
  readonly code = "UNAUTHORIZED";
}

/** Thrown when a request has a valid credential but lacks permission for
 * the requested action — e.g. a `TENANT_STAFF` operator calling a
 * `TENANT_ADMIN`-only endpoint. Maps to HTTP 403. See
 * `middleware/authorize.ts`. */
export class ForbiddenError extends DomainError {
  readonly statusCode = 403;
  readonly code = "FORBIDDEN";
}

/**
 * Thrown by `services/public-booking.service.ts` (Hito 8, Fase 2) when a
 * `(tenantId, phoneNumber)` pair already has the maximum number of
 * simultaneous `PENDING` bookings allowed with a tenant. Maps to HTTP 409.
 * A distinct subclass (rather than reusing {@link ConflictError}) is needed
 * because the public booking-write contract requires the specific error
 * code `PENDING_LIMIT_REACHED`, not the generic `CONFLICT` code other
 * `409`s in this codebase use.
 */
export class PendingLimitError extends DomainError {
  readonly statusCode = 409;
  readonly code = "PENDING_LIMIT_REACHED";
}

/**
 * Thrown by `services/public-booking.service.ts` (Hito 8, Fase 2) when a
 * `(tenantId, phoneNumber)` pair has already created the maximum number of
 * bookings allowed within the trailing 24-hour window. Maps to HTTP 429.
 * A distinct subclass is needed for the same reason as
 * {@link PendingLimitError}: the public contract requires the specific
 * error code `DAILY_LIMIT_REACHED`.
 */
export class DailyLimitError extends DomainError {
  readonly statusCode = 429;
  readonly code = "DAILY_LIMIT_REACHED";
}
