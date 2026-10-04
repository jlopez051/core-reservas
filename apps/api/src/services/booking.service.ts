import { BookingStatus, type Booking, type User } from "@prisma/client";
import {
  bookingRepository,
  type BookingCreateData,
  type FindManyBookingOptions,
} from "../repositories/booking.repository";
import { userRepository } from "../repositories/user.repository";
import { resourceRepository } from "../repositories/resource.repository";
import { serviceRepository } from "../repositories/service.repository";
import { tenantRepository } from "../repositories/tenant.repository";
import { resourceAvailabilityRepository } from "../repositories/resource-availability.repository";
import {
  ConflictError,
  NotFoundError,
  ResourceUnavailableError,
  ServiceNotOfferedError,
  ValidationError,
} from "../errors/domain-error";
import { checkWithinResourceHours, resourceOffersService } from "../validation/resource-availability.rules";
import { canMarkNoShow, isEndAfterStart, isValidStatusTransition } from "../validation/booking.rules";
import { isConfirmedCancellationNotification, isPendingResolutionNotification } from "../validation/booking-notification.rules";
import { resolveContactNameForCreate } from "../validation/booking-contact-name.rules";
import { checkReschedule, rescheduledEndTime, rescheduledStatus, type RescheduleBlockReason } from "../validation/booking-reschedule.rules";
import { notificationService } from "./notification.service";
import type { CreateBookingInput, RescheduleBookingInput, UpdateBookingInput } from "../schemas/booking.schema";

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
 * 3b. (Hito 21c) The resource offers the service (`409 SERVICE_NOT_OFFERED`)
 *    and, when it has own `workingHours`, `[startTime, endTime)` fits them on
 *    `Tenant.timezone` (`409 RESOURCE_UNAVAILABLE`). Panel and portal alike;
 *    the business hours stay a portal-only rule.
 * 4. No overlapping `PENDING`/`CONFIRMED` booking on the same `resourceId`
 *    -> `409 CONFLICT` otherwise (see `bookingRepository.findOverlapping`
 *    for the exact range comparison; the check runs behind a per-Resource
 *    advisory lock, `bookingRepository.lockResourceForBooking`, Hito 12 M2),
 *    and (Hito 21c) no time-off period of the resource overlapping it
 *    (`409 RESOURCE_UNAVAILABLE`), read behind the same lock.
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

    const user = await assertUserBelongsToTenant(input.userId, tenantId);
    const resource = await assertResourceBelongsToTenant(input.resourceId, tenantId);
    const service = await assertServiceBelongsToTenant(input.serviceId, tenantId);

    if (!resource.isActive) {
      throw new ConflictError(`Resource '${input.resourceId}' is not active.`);
    }
    if (!service.isActive) {
      throw new ConflictError(`Service '${input.serviceId}' is not active.`);
    }

    // Hito 21c: what the resource offers and when it works.
    const offered = await resourceAvailabilityRepository.findOfferedServiceIds(input.resourceId);
    if (!resourceOffersService(offered, input.serviceId)) {
      throw new ServiceNotOfferedError("Este recurso no ofrece el servicio elegido.");
    }
    if (resource.workingHours !== null) {
      const tenant = await tenantRepository.findById(tenantId);
      const hoursCheck = checkWithinResourceHours(resource.workingHours, tenant?.timezone ?? "", input.startTime, input.endTime);
      if (!hoursCheck.within) {
        throw new ResourceUnavailableError("La hora elegida queda fuera del horario de este recurso.");
      }
    }

    // Anti-overlap check + create run in the same transaction, behind a
    // per-Resource advisory lock (Hito 12 M2) that closes the Hito 4 race — see
    // `bookingRepository.lockResourceForBooking` for scope and limits.
    return bookingRepository.transaction(async (tx) => {
      // Hito 12 M2 (F-3): serialize per Resource BEFORE the overlap read, so a
      // concurrent creation for the same resource waits for this one to commit
      // and then sees it. Released automatically at commit/rollback.
      await bookingRepository.lockResourceForBooking(input.resourceId, tx);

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

      const timeOff = await bookingRepository.findOverlappingTimeOff(input.resourceId, input.startTime, input.endTime, tx);
      if (timeOff.length > 0) {
        throw new ResourceUnavailableError("El recurso tiene una ausencia en ese horario.");
      }

      const data: BookingCreateData = {
        tenantId,
        userId: input.userId,
        resourceId: input.resourceId,
        serviceId: input.serviceId,
        contactName: resolveContactNameForCreate(input.contactName, user.name),
        startTime: input.startTime,
        endTime: input.endTime,
        status: BookingStatus.PENDING,
        // Hito 20c (F8): freeze the price so later price changes never
        // rewrite this booking's revenue in Finanzas.
        priceAtBooking: service.price,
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
   * `src/validation/booking.rules.ts`) on top of a mandatory optimistic
   * concurrency check (Hito 9, `expectedStatus`, founder-mandated: an
   * Operator can never blindly overwrite another Operator's decision).
   *
   * Order of checks, all before any write:
   * 1. Booking exists in `tenantId` (`404`, uniform).
   * 2. `input.expectedStatus` equals the booking's REAL current status —
   *    otherwise `409 CONFLICT` whose message names the real status. Nothing
   *    is written and no email is sent.
   * 3. `expectedStatus -> status` is allowed by the state machine (the table
   *    in `booking.rules.ts`, unchanged). Any transition not explicitly
   *    allowed — including any transition out of the terminal `CANCELLED`/
   *    `COMPLETED` states, or repeating one already applied — is rejected
   *    with `409 CONFLICT` ("invalid status transition"), not `400`: the
   *    request body is well-formed, it just conflicts with the booking's
   *    state.
   * 4. The write is a compare-and-swap on `expectedStatus`
   *    (`bookingRepository.updateStatus`, atomic `UPDATE ... WHERE id AND
   *    status = expectedStatus`): a `null` return means another write
   *    changed the status between check 2 and this write (the read/write
   *    race, e.g. two simultaneous `PATCH`es with the same `expectedStatus`
   *    — exactly one wins). That also gets `409 CONFLICT` naming the real
   *    status.
   *
   * After a successful write, fires (fire-and-forget, `void`, never awaited)
   * a customer-facing email for exactly two trigger conditions — see
   * `validation/booking-notification.rules.ts` for the pure predicates and
   * their tests: `PENDING -> CONFIRMED`/`PENDING -> CANCELLED` (Hito 9) and,
   * since Hito 13, `CONFIRMED -> CANCELLED` (a business cancelling a booking
   * that was already confirmed — closes a no-show risk the founder
   * approved fixing). Never for `CONFIRMED -> COMPLETED`.
   *
   * @param tenantId - Acting Operator's tenant (from `req.auth`).
   * @param id - `Booking.id`.
   * @param input - `{ status, expectedStatus }`: target status and the
   *   status the caller's UI showed when the Operator decided.
   * @returns The updated booking.
   * @throws NotFoundError when the booking does not exist in `tenantId`.
   * @throws ConflictError when `expectedStatus` is stale, the transition is
   *   invalid, or the compare-and-swap lost a race.
   */
  async updateBookingStatus(tenantId: string, id: string, input: UpdateBookingInput): Promise<Booking> {
    const current = await findOwnBookingOrThrow(tenantId, id);

    if (current.status !== input.expectedStatus) {
      throw new ConflictError(staleStatusMessage(id, input.expectedStatus, current.status));
    }

    if (!isValidStatusTransition(input.expectedStatus, input.status)) {
      throw new ConflictError(
        `Invalid status transition: '${input.expectedStatus}' -> '${input.status}'.`,
      );
    }

    if (input.status === BookingStatus.NO_SHOW && !canMarkNoShow(current.startTime, new Date())) {
      throw new ValidationError("A booking can only be marked as no-show after its start time.");
    }

    const updated = await bookingRepository.updateStatus(tenantId, id, input.expectedStatus, input.status);
    if (!updated) {
      // Lost the read/write race. Re-read (best effort) so the message can
      // still name the real status; fall back to a generic wording if the
      // row somehow vanished.
      const actual = await bookingRepository.findById(id);
      throw new ConflictError(
        actual
          ? staleStatusMessage(id, input.expectedStatus, actual.status)
          : `Booking '${id}' is no longer in status '${input.expectedStatus}' — another operator likely already acted on it.`,
      );
    }

    // Hito 9, Fase A — customer-facing status notification, fire-and-forget
    // (`void`, never awaited): ONLY for the two transitions the founder
    // explicitly approved (2026-09-18, point 3) — PENDING -> CONFIRMED and
    // PENDING -> CANCELLED, compared against `input.expectedStatus` (the value
    // the compare-and-swap just proved was the real one BEFORE this write), never for
    // CONFIRMED -> COMPLETED. Deliberately passes bare ids, not pre-fetched
    // entities: unlike `public-booking.service.ts#createPublicBooking`
    // (Fase 4), which already had `tenant`/`service`/`customer` in hand for
    // its own business logic, this method has none of those loaded — eagerly
    // fetching them here would add awaited DB round-trips to the `PATCH`
    // response's hot path for a notification that must never delay it. See
    // `notification.service.ts#sendBookingStatusUpdateNotification` for
    // where those reads happen instead (inside the same try/catch that
    // already guarantees this never throws). The trigger condition itself is
    // `validation/booking-notification.rules.ts#isPendingResolutionNotification`
    // (extracted so it's unit-testable without Postgres/Resend).
    if (isPendingResolutionNotification(input.expectedStatus, input.status)) {
      void notificationService.sendBookingStatusUpdateNotification({
        tenantId,
        bookingId: updated.id,
        userId: updated.userId,
        contactName: updated.contactName,
        serviceId: updated.serviceId,
        resourceId: updated.resourceId,
        startTime: updated.startTime,
        newStatus: input.status,
      });
    }

    // Hito 13 (`docs/hitos/13d_noshow_notification.md`) — founder-approved
    // scope extension (2026-09-28): CONFIRMED -> CANCELLED ALSO notifies the
    // end customer, fire-and-forget, same non-blocking contract as the
    // branch above. Before this, a business cancelling an ALREADY-CONFIRMED
    // booking left the customer believing "Confirmado" was still true — a
    // real no-show risk (the founder-approved problem statement). Mutually
    // exclusive with the branch above by construction (see
    // `booking-notification.rules.test.ts`, "never both fire"): that one
    // requires `expectedStatus === PENDING`, this one requires
    // `expectedStatus === CONFIRMED`. `booking.rules.ts`'s transition table
    // is untouched — CONFIRMED -> CANCELLED was already a valid transition
    // (Hito 4); this only adds a notification for it, never a new state.
    if (isConfirmedCancellationNotification(input.expectedStatus, input.status)) {
      void notificationService.sendBookingCancelledAfterConfirmedNotification({
        tenantId,
        bookingId: updated.id,
        userId: updated.userId,
        contactName: updated.contactName,
        serviceId: updated.serviceId,
        resourceId: updated.resourceId,
        startTime: updated.startTime,
      });
    }

    return updated;
  },

  /**
   * Moves a booking to another time from the panel (Hito 26d, gate 4.4
   * approved by the founder on 2026-10-04). Same resource and service; the
   * booking keeps its duration and its status, and its reminder is reset.
   *
   * Checks, before any write: the booking exists in `tenantId` (`404`);
   * `expectedStartTime` is still its start time (`409`, another operator or
   * the customer moved it); it is `PENDING`/`CONFIRMED` and the new time is
   * different and not past (`409`/`400`); then every availability rule of
   * {@link moveBooking}. Business hours and closures are NOT enforced here,
   * same as creating from the panel (the dialog warns instead).
   *
   * A `CONFIRMED` booking emails the customer the new time and link
   * (fire-and-forget); a `PENDING` one gets the confirmation email later.
   *
   * @param tenantId - Acting Operator's tenant (from `req.auth`).
   * @param id - `Booking.id`.
   * @param input - `{ startTime, expectedStartTime }`.
   * @param now - Current time (injectable).
   * @returns The moved booking.
   */
  async rescheduleBooking(tenantId: string, id: string, input: RescheduleBookingInput, now: Date = new Date()): Promise<Booking> {
    const current = await findOwnBookingOrThrow(tenantId, id);
    if (current.startTime.getTime() !== input.expectedStartTime.getTime()) {
      throw new ConflictError(`Booking '${id}' changed time meanwhile. Reload it and try again.`);
    }
    const check = checkReschedule(current.status, current.startTime, input.startTime, now);
    if (!check.allowed) {
      throwRescheduleBlocked(id, check.reason);
    }

    const moved = await moveBooking(current, input.startTime, rescheduledStatus(current.status, false));

    if (moved.status === BookingStatus.CONFIRMED) {
      void notificationService.sendBookingRescheduledNotification({
        tenantId,
        bookingId: moved.id,
        userId: moved.userId,
        contactName: moved.contactName,
        serviceId: moved.serviceId,
        resourceId: moved.resourceId,
        previousStartTime: current.startTime,
        startTime: moved.startTime,
      });
    }
    return moved;
  },
};

/**
 * Maps a {@link RescheduleBlockReason} to its domain error: not active or the
 * same time is a `409` (the booking's state blocks it), a past time a `400`.
 */
function throwRescheduleBlocked(id: string, reason: RescheduleBlockReason): never {
  if (reason === "IN_PAST") {
    throw new ValidationError("The new time must be in the future.");
  }
  if (reason === "SAME_TIME") {
    throw new ConflictError(`Booking '${id}' already starts at that time.`);
  }
  throw new ConflictError(`Booking '${id}' is no longer active and cannot change time.`);
}

/**
 * Moves `booking` to `newStart` (Hito 26d), shared by the panel
 * (`rescheduleBooking`) and the customer's link
 * (`public-booking-manage.service.ts`). Keeps the resource, the service and
 * the duration; writes `status` (the caller decides it) and clears
 * `reminderSentAt`.
 *
 * Same availability rules as {@link bookingService.createBooking}, in the
 * same order: resource and service active (`409`), the resource offers the
 * service (`409 SERVICE_NOT_OFFERED`), its own working hours
 * (`409 RESOURCE_UNAVAILABLE`); then, inside the transaction and behind the
 * per-resource lock, no other active booking overlapping (`409`, the booking
 * itself excluded) and no time off (`409 RESOURCE_UNAVAILABLE`). The write is
 * a compare-and-swap on the status and start time read, so a concurrent move,
 * cancel or confirmation gives `409` instead of being overwritten.
 *
 * @param booking - The current row, already checked to belong to its tenant and be movable.
 * @param newStart - New `startTime`.
 * @param newStatus - Status to write (`rescheduledStatus`).
 * @returns The updated booking.
 */
export async function moveBooking(booking: Booking, newStart: Date, newStatus: BookingStatus): Promise<Booking> {
  const newEnd = rescheduledEndTime(booking.startTime, booking.endTime, newStart);
  const resource = await assertResourceBelongsToTenant(booking.resourceId, booking.tenantId);
  const service = await assertServiceBelongsToTenant(booking.serviceId, booking.tenantId);
  if (!resource.isActive) {
    throw new ConflictError(`Resource '${booking.resourceId}' is not active.`);
  }
  if (!service.isActive) {
    throw new ConflictError(`Service '${booking.serviceId}' is not active.`);
  }

  const offered = await resourceAvailabilityRepository.findOfferedServiceIds(booking.resourceId);
  if (!resourceOffersService(offered, booking.serviceId)) {
    throw new ServiceNotOfferedError("Este recurso no ofrece el servicio elegido.");
  }
  if (resource.workingHours !== null) {
    const tenant = await tenantRepository.findById(booking.tenantId);
    const hoursCheck = checkWithinResourceHours(resource.workingHours, tenant?.timezone ?? "", newStart, newEnd);
    if (!hoursCheck.within) {
      throw new ResourceUnavailableError("La hora elegida queda fuera del horario de este recurso.");
    }
  }

  return bookingRepository.transaction(async (tx) => {
    await bookingRepository.lockResourceForBooking(booking.resourceId, tx);

    const overlapping = await bookingRepository.findOverlapping(booking.resourceId, newStart, newEnd, tx, booking.id);
    if (overlapping.length > 0) {
      throw new ConflictError(`Resource '${booking.resourceId}' already has a booking overlapping this time range.`);
    }
    const timeOff = await bookingRepository.findOverlappingTimeOff(booking.resourceId, newStart, newEnd, tx);
    if (timeOff.length > 0) {
      throw new ResourceUnavailableError("El recurso tiene una ausencia en ese horario.");
    }

    const updated = await bookingRepository.reschedule(
      booking.tenantId,
      booking.id,
      { status: booking.status, startTime: booking.startTime },
      { startTime: newStart, endTime: newEnd, status: newStatus },
      tx,
    );
    if (!updated) {
      throw new ConflictError(`Booking '${booking.id}' changed while moving it. Reload it and try again.`);
    }
    return updated;
  });
}

/** Message for a stale `expectedStatus` (`409`): names the REAL status so
 * the caller can re-sync without another round trip. Ids/statuses only, no
 * PII. */
function staleStatusMessage(id: string, expected: BookingStatus, actual: BookingStatus): string {
  return `Booking '${id}' is not in status '${expected}' — it is currently '${actual}'. Another operator likely already acted on it.`;
}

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
 * this `tenantId`; returns it otherwise (its `name` is the fallback snapshot
 * for `Booking.contactName`). Same status code whether the user doesn't exist at all
 * or exists in a different tenant — see class-level doc comment. */
async function assertUserBelongsToTenant(userId: string, tenantId: string): Promise<User> {
  const user = await userRepository.findById(userId);
  if (!user || user.tenantId !== tenantId) {
    throw new NotFoundError(`User '${userId}' not found.`);
  }
  return user;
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
