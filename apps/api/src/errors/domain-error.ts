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

/**
 * Thrown by `services/public-booking.service.ts` (Hito 9, `docs/hitos/09h_fix_business_hours.md`)
 * when a PUBLIC booking request's `[startTime, endTime)` does not fall inside
 * the tenant's opening hours (`Tenant.businessHours`, read on
 * `Tenant.timezone`), including a tenant with no opening hours configured.
 * Maps to HTTP 400, the existing convention for "the input fails a
 * business-rule validation performed by the service layer" (same class of
 * failure as {@link ValidationError}: the request itself is what is wrong and
 * retrying the same values can never succeed, unlike `409` where competing
 * STATE, e.g. an overlap or a pending cap, is what blocks a valid request).
 * A distinct subclass with its own code (rather than reusing
 * {@link ValidationError}) is needed so the portal can tell it apart from
 * `VALIDATION_ERROR` ("that time has passed") and show the right copy. Never
 * thrown by the internal Operator-facing `POST /api/bookings`.
 */
export class OutsideBusinessHoursError extends DomainError {
  readonly statusCode = 400;
  readonly code = "OUTSIDE_BUSINESS_HOURS";
}

/**
 * Thrown by `services/public-booking.service.ts` (Hito 12 M2, finding F-1 of
 * `docs/hitos/11a_pulido_developers.md`) when a PUBLIC booking request's
 * `startTime` falls on a local calendar day (in `Tenant.timezone`) more than
 * `PUBLIC_BOOKING_MAX_ADVANCE_DAYS` (default 14) after today. Maps to HTTP 400,
 * same convention and reasoning as {@link OutsideBusinessHoursError}: the
 * request itself is what is wrong and the same value can never succeed later
 * this week, unlike a `409` where competing state blocks a valid request. Own
 * code so the portal can show its own copy. Never thrown by the internal
 * Operator-facing `POST /api/bookings` (an Operator may book any date).
 */
export class BookingTooFarAheadError extends DomainError {
  readonly statusCode = 400;
  readonly code = "BOOKING_TOO_FAR_AHEAD";
}

/**
 * Hito 21c: the resource cannot take a booking at that time, because it is
 * outside the resource's own hours or inside one of its time-off periods.
 * `409` like an overlap (the request is well formed; the resource's state
 * blocks it), with its own code so the portal shows "hora no disponible"
 * without revealing why. Thrown by `booking.service.ts#createBooking`, so it
 * applies to the panel and the portal alike.
 */
export class ResourceUnavailableError extends DomainError {
  readonly statusCode = 409;
  readonly code = "RESOURCE_UNAVAILABLE";
}

/**
 * Hito 21c: the resource does not offer the requested service
 * (`ResourceService`). `409`, own code; panel and portal alike.
 */
export class ServiceNotOfferedError extends DomainError {
  readonly statusCode = 409;
  readonly code = "SERVICE_NOT_OFFERED";
}

/**
 * Hito 22a: the customer tried to cancel from their booking link but the
 * booking is no longer active or the cancellation window has closed. `409`
 * with its own code so the portal can show the business's phone instead.
 */
export class CustomerCancelNotAllowedError extends DomainError {
  readonly statusCode = 409;
  readonly code = "CANCEL_NOT_ALLOWED";
}

/**
 * Hito 26d: the customer tried to move their booking from the link but it is
 * no longer active or the 24 h window (the same as cancelling) has closed.
 * `409` with its own code so the portal can show the business's phone.
 */
export class CustomerRescheduleNotAllowedError extends DomainError {
  readonly statusCode = 409;
  readonly code = "RESCHEDULE_NOT_ALLOWED";
}

/**
 * Hito 25c (F8, gate 4.3 approved by Juan on 2026-10-03): image uploads are not configured on this server
 * (`SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` unset). `503`: the request is fine, the server cannot take it.
 */
export class UploadsNotConfiguredError extends DomainError {
  readonly statusCode = 503;
  readonly code = "UPLOADS_NOT_CONFIGURED";
}

/** Hito 25c: the uploaded file is not a JPEG, PNG or WebP image (checked by its bytes, not its name or header). */
export class InvalidImageError extends DomainError {
  readonly statusCode = 400;
  readonly code = "INVALID_IMAGE";
}

/** Hito 25c: the uploaded file is larger than `IMAGE_UPLOAD_MAX_BYTES`. */
export class ImageTooLargeError extends DomainError {
  readonly statusCode = 413;
  readonly code = "IMAGE_TOO_LARGE";
}

/** Hito 25c: the storage provider refused or did not answer. `502`: the failure is upstream, retrying may work. */
export class StorageUnavailableError extends DomainError {
  readonly statusCode = 502;
  readonly code = "STORAGE_UNAVAILABLE";
}
