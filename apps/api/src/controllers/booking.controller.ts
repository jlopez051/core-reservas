import type { Request, Response } from "express";
import type { Booking, BookingStatus } from "@prisma/client";
import type { ApiSuccessResponse } from "@core-reservas/types";
import { bookingService } from "../services/booking.service";
import type { FindManyBookingOptions } from "../repositories/booking.repository";
import type { CreateBookingInput, RescheduleBookingInput, UpdateBookingInput } from "../schemas/booking.schema";
import { ValidationError } from "../errors/domain-error";
import { getAuth } from "../utils/request-auth";

/**
 * HTTP mapping for `/api/bookings`. Delegates all business logic to
 * `booking.service.ts` and responds using the shared `ApiResponse`
 * envelope from `@core-reservas/types`. Request bodies have already been
 * validated and typed by `validateBody` (see `booking.routes.ts`) before
 * reaching these handlers.
 *
 * Express 5's router forwards rejected promises from async handlers to the
 * global error handler automatically, so no manual try/catch is needed
 * here — thrown `DomainError`s from the service are mapped to the correct
 * HTTP status by `src/middleware/error-handler.ts`.
 *
 * Hito 5: `tenantId` is ALWAYS taken from `req.auth.tenantId` (populated by
 * `middleware/authenticate.ts`), never from the client's body/query — a
 * `?tenantId=` on `listBookings` is parsed away and never forwarded to the
 * service (see `getListOptionsFromQuery`), so a caller cannot force the
 * response to another tenant's data.
 *
 * No `deleteBooking` handler at all — not even a soft-delete. Cancelling a
 * booking is `PATCH { status: 'CANCELLED' }` (founder decision).
 */

/** POST /api/bookings */
export async function createBooking(req: Request, res: Response<ApiSuccessResponse<Booking>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const input = req.body as CreateBookingInput;
  const booking = await bookingService.createBooking(tenantId, input);
  res.status(201).json({ success: true, data: booking });
}

/** GET /api/bookings?resourceId=&userId=&status= — scoped to the
 * authenticated operator's own tenant; `resourceId`/`userId`/`status`
 * remain optional filters. Any `?tenantId=` query value sent by the client
 * is ignored (see class-level doc comment). */
export async function listBookings(req: Request, res: Response<ApiSuccessResponse<Booking[]>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const options = getListOptionsFromQuery(req, tenantId);
  const bookings = await bookingService.listBookings(options);
  res.status(200).json({ success: true, data: bookings });
}

/** GET /api/bookings/:id — 404 if the id belongs to another tenant. */
export async function getBookingById(req: Request, res: Response<ApiSuccessResponse<Booking>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const booking = await bookingService.getBookingById(tenantId, getIdParam(req));
  res.status(200).json({ success: true, data: booking });
}

/** PATCH /api/bookings/:id — body only accepts `{ status, expectedStatus }`,
 * BOTH required (`expectedStatus` = the status the caller's UI showed; a
 * missing/invalid one is a `400`). `409` if `expectedStatus` is stale (the
 * message names the real status) or the transition is not allowed by the
 * `Booking` state machine (see `src/validation/booking.rules.ts`). 404 if the
 * id belongs to another tenant. */
export async function updateBookingStatus(req: Request, res: Response<ApiSuccessResponse<Booking>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const input = req.body as UpdateBookingInput;
  const booking = await bookingService.updateBookingStatus(tenantId, getIdParam(req), input);
  res.status(200).json({ success: true, data: booking });
}

/** PATCH /api/bookings/:id/time (Hito 26d) — body `{ startTime, expectedStartTime }`.
 * `409` if the booking moved meanwhile, is no longer active, the slot is taken
 * or the resource is unavailable; `400` for a past time; `404` for another
 * tenant's id. */
export async function rescheduleBooking(req: Request, res: Response<ApiSuccessResponse<Booking>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const input = req.body as RescheduleBookingInput;
  const booking = await bookingService.rescheduleBooking(tenantId, getIdParam(req), input);
  res.status(200).json({ success: true, data: booking });
}

/**
 * Narrows `req.params.id` to a plain string. Express's route params are
 * typed `string | string[]` to account for repeatable path segments
 * (e.g. `:id*`), which none of these routes use — a `:id[]` value here
 * would indicate a malformed request, so it is rejected as a 400 rather
 * than silently coerced.
 */
function getIdParam(req: Request): string {
  const { id } = req.params;
  if (typeof id !== "string" || id.length === 0) {
    throw new ValidationError("A single, non-empty 'id' path parameter is required.");
  }
  return id;
}

const VALID_STATUSES: readonly string[] = ["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"];

/** Parses `?resourceId=&userId=&status=` into {@link FindManyBookingOptions},
 * always scoped to `tenantId` (the caller's own tenant from `req.auth`,
 * never the query string — see class-level doc comment). Any `tenantId`
 * present in `req.query` is deliberately never read here. */
function getListOptionsFromQuery(req: Request, tenantId: string): FindManyBookingOptions {
  const { resourceId, userId, status } = req.query;

  if (resourceId !== undefined && (typeof resourceId !== "string" || resourceId.length === 0)) {
    throw new ValidationError("Query parameter 'resourceId' must be a single, non-empty string.");
  }
  if (userId !== undefined && (typeof userId !== "string" || userId.length === 0)) {
    throw new ValidationError("Query parameter 'userId' must be a single, non-empty string.");
  }
  if (status !== undefined && (typeof status !== "string" || !VALID_STATUSES.includes(status))) {
    throw new ValidationError(`Query parameter 'status' must be one of ${VALID_STATUSES.join(", ")}.`);
  }

  return {
    tenantId,
    ...(resourceId !== undefined ? { resourceId: resourceId as string } : {}),
    ...(userId !== undefined ? { userId: userId as string } : {}),
    ...(status !== undefined ? { status: status as BookingStatus } : {}),
  };
}
