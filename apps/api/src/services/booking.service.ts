import { BookingStatus, type Booking } from "@prisma/client";
import {
  bookingRepository,
  type BookingCreateData,
  type FindManyBookingOptions,
} from "../repositories/booking.repository";
import { userRepository } from "../repositories/user.repository";
import { resourceRepository } from "../repositories/resource.repository";
import { serviceRepository } from "../repositories/service.repository";
import { ConflictError, NotFoundError, ValidationError } from "../errors/domain-error";
import { isEndAfterStart, isValidStatusTransition } from "../validation/booking.rules";
import { notificationService } from "./notification.service";
import type { CreateBookingInput, UpdateBookingInput } from "../schemas/booking.schema";

/**
 * Business logic for the `Booking` entity. Framework-agnostic: knows
 * nothing about Express or HTTP status codes, only about
 * {@link ConflictError} / {@link NotFoundError} / {@link ValidationError},
 * which the controller's error handler maps to the right response.
 *
 * `createBooking` validates, in order:
 * 1. `endTime > startTime` (also re-checked here — defense in depth, see
 *    `createBookingSchema`'s `.refine`).
 * 2. `User`/`Resource`/`Service` exist AND belong to the same `tenantId`
 *    as the booking. Both "doesn't exist" and "exists but in another
 *    tenant" map to the SAME `404 NOT_FOUND`, deliberately, so a caller
 *    cannot use this endpoint to probe whether an id exists in a tenant it
 *    doesn't belong to.
 * 3. `Resource`/`Service` are `isActive: true` -> `409 CONFLICT` otherwise.
 * 4. No overlapping `PENDING`/`CONFIRMED` booking on the same `resourceId`
 *    -> `409 CONFLICT` otherwise (see `bookingRepository.findOverlapping`
 *    for the exact range comparison and the accepted race condition).
 *
 * Hito 5: every method now takes the acting Operator's `tenantId` as an
 * explicit parameter (always sourced from `req.auth.tenantId` by
 * `booking.controller.ts`, never from client body/query — see
 * `booking.schema.ts`). `getBookingById`/`updateBookingStatus` additionally
 * enforce that the booking belongs to that `tenantId` (same uniform `404`
 * treatment as point 2 above).
 */
export const bookingService = {
  async createBooking(tenantId: string, input: CreateBookingInput): Promise<Booking> {
    if (!isEndAfterStart(input.startTime, input.endTime)) {
      throw new ValidationError("endTime must be strictly after startTime.");
    }

    await assertUserBelongsToTenant(input.userId, tenantId);
    const resource = await assertResourceBelongsToTenant(input.resourceId, tenantId);
    const service = await assertServiceBelongsToTenant(input.serviceId, tenantId);

    if (!resource.isActive) {
      throw new ConflictError(`Resource '${input.resourceId}' is not active.`);
    }
    if (!service.isActive) {
      throw new ConflictError(`Service '${input.serviceId}' is not active.`);
    }

    // Anti-overlap check + create run in the same transaction so no other
    // request can slip a conflicting booking in between the check and the
    // insert under normal (non-exact-boundary-race) conditions — see the
    // KNOWN RACE CONDITION note on `bookingRepository.findOverlapping`.
    return bookingRepository.transaction(async (tx) => {
      const overlapping = await bookingRepository.findOverlapping(
        input.resourceId,
        input.startTime,
        input.endTime,
        tx,
      );
      if (overlapping.length > 0) {
        throw new ConflictError(
          `Resource '${input.resourceId}' already has a booking overlapping this time range.`,
        );
      }

      const data: BookingCreateData = {
        tenantId,
        userId: input.userId,
        resourceId: input.resourceId,
        serviceId: input.serviceId,
        startTime: input.startTime,
        endTime: input.endTime,
        status: BookingStatus.PENDING,
      };

      return bookingRepository.create(data, tx);
    });
  },

  /** `options.tenantId` is always the authenticated operator's own tenant
   * (set by `booking.controller.ts` from `req.auth.tenantId`) — any
   * `tenantId` a client still sends in the query string is ignored, never
   * used to scope the query (see `booking.controller.ts`). */
  async listBookings(options: FindManyBookingOptions): Promise<Booking[]> {
    return bookingRepository.findMany(options);
  },

  async getBookingById(tenantId: string, id: string): Promise<Booking> {
    return findOwnBookingOrThrow(tenantId, id);
  },

  /**
   * Applies the `Booking.status` state machine (see
   * `src/validation/booking.rules.ts`). Any transition not explicitly
   * allowed — including any transition out of the terminal `CANCELLED`/
   * `COMPLETED` states, or repeating one already applied — is rejected
   * with `409 CONFLICT` ("invalid status transition"), not `400`: the
   * request body is well-formed (a valid `BookingStatus` value), it just
   * conflicts with the booking's current state.
   *
   * Hito 9, Fase A: the actual write is now a compare-and-swap
   * (`bookingRepository.updateStatus`, see its doc comment) — a `null`
   * return means a second Operator's `PATCH` already changed this
   * booking's status between this method's read (above) and its write,
   * even though THIS request's own transition looked valid against its
   * own (now-stale) read. That also gets `409 CONFLICT`, with a message
   * that lets an Operator tell the two `409` cases apart.
   */
  async updateBookingStatus(tenantId: string, id: string, input: UpdateBookingInput): Promise<Booking> {
    const current = await findOwnBookingOrThrow(tenantId, id);

    if (!isValidStatusTransition(current.status, input.status)) {
      throw new ConflictError(
        `Invalid status transition: '${current.status}' -> '${input.status}'.`,
      );
    }

    const updated = await bookingRepository.updateStatus(id, current.status, input.status);
    if (!updated) {
      throw new ConflictError(
        `Booking '${id}' is no longer in status '${current.status}' — another operator likely already acted on it.`,
      );
    }

    // Hito 9, Fase A — customer-facing status notification, fire-and-forget
    // (`void`, never awaited): ONLY for the two transitions the founder
    // explicitly approved (2026-09-18, point 3) — PENDING -> CONFIRMED and
    // PENDING -> CANCELLED, compared against `current.status` (the value
    // read BEFORE this write), never for CONFIRMED -> CANCELLED or
    // CONFIRMED -> COMPLETED. Deliberately passes bare ids, not pre-fetched
    // entities: unlike `public-booking.service.ts#createPublicBooking`
    // (Fase 4), which already had `tenant`/`service`/`customer` in hand for
    // its own business logic, this method has none of those loaded — eagerly
    // fetching them here would add awaited DB round-trips to the `PATCH`
    // response's hot path for a notification that must never delay it. See
    // `notification.service.ts#sendBookingStatusUpdateNotification` for
    // where those reads happen instead (inside the same try/catch that
    // already guarantees this never throws).
    if (
      current.status === BookingStatus.PENDING &&
      (input.status === BookingStatus.CONFIRMED || input.status === BookingStatus.CANCELLED)
    ) {
      void notificationService.sendBookingStatusUpdateNotification({
        tenantId,
        bookingId: updated.id,
        userId: updated.userId,
        serviceId: updated.serviceId,
        resourceId: updated.resourceId,
        startTime: updated.startTime,
        newStatus: input.status,
      });
    }

    return updated;
  },
};

/** Throws {@link NotFoundError} (404) if no `Booking` exists with this id
 * IN this `tenantId` — same status code whether it doesn't exist at all or
 * belongs to a different tenant. */
async function findOwnBookingOrThrow(tenantId: string, id: string): Promise<Booking> {
  const booking = await bookingRepository.findById(id);
  if (!booking || booking.tenantId !== tenantId) {
    throw new NotFoundError(`Booking '${id}' not found.`);
  }
  return booking;
}

/** Throws {@link NotFoundError} (404) if no `User` exists with this id in
 * this `tenantId`. Same status code whether the user doesn't exist at all
 * or exists in a different tenant — see class-level doc comment. */
async function assertUserBelongsToTenant(userId: string, tenantId: string): Promise<void> {
  const user = await userRepository.findById(userId);
  if (!user || user.tenantId !== tenantId) {
    throw new NotFoundError(`User '${userId}' not found.`);
  }
}

/** Throws {@link NotFoundError} (404) if no `Resource` exists with this id
 * in this `tenantId`; returns it otherwise so callers can check
 * `isActive` without a second query. */
async function assertResourceBelongsToTenant(resourceId: string, tenantId: string) {
  const resource = await resourceRepository.findById(resourceId);
  if (!resource || resource.tenantId !== tenantId) {
    throw new NotFoundError(`Resource '${resourceId}' not found.`);
  }
  return resource;
}

/** Throws {@link NotFoundError} (404) if no `Service` exists with this id
 * in this `tenantId`; returns it otherwise so callers can check
 * `isActive` without a second query. */
async function assertServiceBelongsToTenant(serviceId: string, tenantId: string) {
  const service = await serviceRepository.findById(serviceId);
  if (!service || service.tenantId !== tenantId) {
    throw new NotFoundError(`Service '${serviceId}' not found.`);
  }
  return service;
}
