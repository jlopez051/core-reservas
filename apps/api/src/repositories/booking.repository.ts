import type { Booking, BookingStatus, Prisma, ResourceTimeOff } from "@prisma/client";
import { prisma } from "./prisma-client";
import { ACTIVE_BOOKING_STATUSES } from "../validation/booking.rules";
import { resourceLockKeys } from "../utils/advisory-lock-key";

/** Data accepted by `create` — this repository only ever touches the
 * `Booking` table itself. Uses the "unchecked" input variant so
 * `tenantId`/`userId`/`resourceId`/`serviceId` are set directly as scalars
 * (rather than through nested `connect` relations), matching
 * `resource.repository.ts` / `service.repository.ts`. */
export type BookingCreateData = Prisma.BookingUncheckedCreateInput;

export interface FindManyBookingOptions {
  tenantId: string;
  resourceId?: string;
  userId?: string;
  status?: BookingStatus;
}

/** Any Prisma client capable of running `Booking` queries — either the
 * shared singleton or the `tx` handle passed into a `prisma.$transaction`
 * callback. Accepting this type (instead of hardcoding the singleton)
 * lets `create`/`findOverlapping` run inside `booking.service.ts`'s
 * anti-overlap transaction. */
type BookingClient = Pick<Prisma.TransactionClient, "booking">;

/** The handle passed to a {@link bookingRepository.transaction} callback:
 * `BookingClient` plus raw execution, needed only to take the per-Resource
 * advisory lock ({@link bookingRepository.lockResourceForBooking}). */
type BookingTransactionClient = Pick<Prisma.TransactionClient, "booking" | "resourceTimeOff" | "$executeRaw">;

/** Client able to read `ResourceTimeOff` (the singleton or a transaction). */
type TimeOffClient = Pick<Prisma.TransactionClient, "resourceTimeOff">;

/**
 * Prisma-based data access for the `Booking` entity. This is the only
 * module allowed to import `@prisma/client` for bookings —
 * `booking.service.ts` depends on this module, never on Prisma directly
 * (see `src/repositories/README.md`).
 *
 * No `softDelete`/`delete` here: Hito 4 ships no physical
 * `DELETE /api/bookings/:id` endpoint — cancelling is
 * `PATCH { status: 'CANCELLED' }` (founder decision — see
 * `docs/hitos/04_user_booking_crud.md`).
 */
export const bookingRepository = {
  /**
   * Runs `fn` inside a `prisma.$transaction` interactive transaction,
   * handing it a `BookingClient` scoped to that transaction. Keeps the raw
   * `@prisma/client` `$transaction` API confined to this repository —
   * `booking.service.ts` only ever sees `bookingRepository.*`, never
   * `prisma` directly (see `src/repositories/README.md`).
   */
  transaction<T>(fn: (client: BookingTransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction((tx) => fn(tx));
  },

  /**
   * Serializes booking creation PER `Resource` (Hito 12 M2, finding F-3): takes
   * a transaction-scoped Postgres advisory lock (`pg_advisory_xact_lock`) keyed
   * on the resource id (`utils/advisory-lock-key.ts`). MUST be the first call
   * inside {@link bookingRepository.transaction}, before `findOverlapping`.
   *
   * Why it closes the race: two concurrent creations for the same resource now
   * queue on the lock; the second runs its overlap read only after the first
   * COMMITTED, and under `READ COMMITTED` each statement takes a fresh
   * snapshot, so it sees the first booking and gets a `409`. The lock is
   * released automatically at COMMIT/ROLLBACK, including on error, and needs no
   * migration or schema change.
   *
   * Scope and limits (see `docs/hitos/12b_m2_prepilot_hardening.md`):
   * - Only code that takes this lock is serialized. Every booking CREATION path
   *   in this app goes through `bookingService.createBooking` (public portal and
   *   Operator `POST /api/bookings`), and `PATCH` cannot introduce a new active
   *   booking (`CANCELLED`/`COMPLETED` are terminal). A future writer that
   *   inserts bookings by another route (raw SQL, a bot that bypasses the
   *   service) is NOT protected: a real exclusion constraint would be.
   * - It waits without a timeout of its own; Prisma's interactive-transaction
   *   timeout (default 5 s) applies, so extreme contention on one resource
   *   surfaces as a 500, not as a double booking.
   * - Advisory locks are per database, and work with transaction-mode poolers
   *   (unlike session-level ones).
   *
   * @param resourceId - `Resource.id` of the booking being created.
   * @param client - The `tx` handle of the enclosing transaction.
   */
  async lockResourceForBooking(resourceId: string, client: BookingTransactionClient): Promise<void> {
    const [namespace, key] = resourceLockKeys(resourceId);
    // `$executeRaw` (not `$queryRaw`): the function returns `void`, which
    // Prisma cannot deserialize as a result set.
    await client.$executeRaw`SELECT pg_advisory_xact_lock(${namespace}::int, ${key}::int)`;
  },

  create(data: BookingCreateData, client: BookingClient = prisma): Promise<Booking> {
    return client.booking.create({ data });
  },

  /**
   * Hito 26c: confirmed bookings with no reminder yet whose start falls in
   * `(from, to]`, earliest first, across every active tenant. `take` bounds
   * one tick of the reminder job.
   */
  findReminderCandidates(from: Date, to: Date, take: number): Promise<Booking[]> {
    return prisma.booking.findMany({
      where: {
        status: "CONFIRMED",
        reminderSentAt: null,
        startTime: { gt: from, lte: to },
        tenant: { isActive: true },
      },
      orderBy: { startTime: "asc" },
      take,
    });
  },

  /**
   * Hito 26c: claims the reminder of one booking (compare-and-swap on
   * `reminderSentAt IS NULL` and `CONFIRMED`), so two API processes never
   * both send it. `true` only for the caller that won the claim.
   */
  async claimReminder(tenantId: string, id: string, now: Date): Promise<boolean> {
    const { count } = await prisma.booking.updateMany({
      where: { id, tenantId, status: "CONFIRMED", reminderSentAt: null },
      data: { reminderSentAt: now },
    });
    return count === 1;
  },

  findById(id: string): Promise<Booking | null> {
    return prisma.booking.findUnique({ where: { id } });
  },

  findMany(options: FindManyBookingOptions): Promise<Booking[]> {
    return prisma.booking.findMany({
      where: {
        tenantId: options.tenantId,
        ...(options.resourceId !== undefined ? { resourceId: options.resourceId } : {}),
        ...(options.userId !== undefined ? { userId: options.userId } : {}),
        ...(options.status !== undefined ? { status: options.status } : {}),
      },
      orderBy: { startTime: "desc" },
    });
  },

  /**
   * Status-only write (the time moves through {@link bookingRepository.reschedule}, Hito 26d) — `PATCH` is the
   * sole write path after creation, and it only accepts `{ status,
   * expectedStatus }`.
   *
   * Compare-and-swap, not a blind `UPDATE` (Hito 9, Fase A; base changed in
   * Hito 9 `expectedStatus`). `expectedStatus` is the status the CALLER
   * declared it acted on (the one its UI showed the operator, validated by
   * `booking.service.ts#updateBookingStatus` against the real current
   * status); the `WHERE id AND status = expectedStatus` clause
   * (`updateMany`, not `update`) makes the write atomic, so it also covers
   * a second Operator racing the SAME booking between the service's read
   * and this write — see `docs/hitos/cto-memo-hito9-blueprint-architecture.md`,
   * Finding point 3, and `docs/hitos/09e_expected_status.md`.
   *
   * Returns `null` when the compare-and-swap did not apply (`count ===
   * 0`) — i.e. the stored `status` is not `expectedStatus` (at the time of
   * the write). Deliberately does NOT throw here: every other domain error
   * (`ConflictError`, etc.) in this codebase is raised by the service
   * layer, not the repository (see `booking.service.ts`), and this keeps
   * that boundary intact.
   *
   * @param tenantId - Owning `Tenant.id`; the swap never touches another tenant's row.
   * @param id - `Booking.id`.
   * @param expectedStatus - Status the row must have for the write to apply.
   * @param newStatus - Status to write.
   * @returns The updated booking, or `null` if the swap did not apply.
   */
  async updateStatus(
    tenantId: string,
    id: string,
    expectedStatus: BookingStatus,
    newStatus: BookingStatus,
  ): Promise<Booking | null> {
    const result = await prisma.booking.updateMany({
      where: { id, tenantId, status: expectedStatus },
      data: { status: newStatus },
    });
    if (result.count === 0) {
      return null;
    }
    return prisma.booking.findFirst({ where: { id, tenantId } });
  },

  /**
   * Moves a booking to a new time (Hito 26d). Compare-and-swap on the status
   * AND start time the caller read, so a concurrent move, cancel or
   * confirmation wins cleanly (`null`). Clears `reminderSentAt`: the new time
   * gets its own day-before reminder. Runs inside the booking transaction,
   * after the per-resource lock and the overlap checks.
   *
   * @param tenantId - Owning `Tenant.id`.
   * @param id - `Booking.id`.
   * @param expected - `status` and `startTime` the row must still have.
   * @param data - New `startTime`, `endTime` and `status`.
   * @param client - The `tx` handle of the enclosing transaction.
   * @returns The updated booking, or `null` if the swap did not apply.
   */
  async reschedule(
    tenantId: string,
    id: string,
    expected: { status: BookingStatus; startTime: Date },
    data: { startTime: Date; endTime: Date; status: BookingStatus },
    client: BookingClient = prisma,
  ): Promise<Booking | null> {
    const { count } = await client.booking.updateMany({
      where: { id, tenantId, status: expected.status, startTime: expected.startTime },
      data: { ...data, reminderSentAt: null },
    });
    if (count === 0) {
      return null;
    }
    return client.booking.findFirst({ where: { id, tenantId } });
  },

  /**
   * Anti-overlap check (application-level, not a Postgres exclusion
   * constraint — founder decision, see Hito 4 scope). Returns any existing
   * `PENDING`/`CONFIRMED` booking on the same `resourceId` whose range
   * overlaps `[startTime, endTime)`: `existing.startTime < endTime AND
   * existing.endTime > startTime`. A back-to-back booking (one ends
   * exactly when the other starts) does NOT count as an overlap, since the
   * comparison is strict on both sides.
   *
   * RACE CONDITION (Hito 4: known and accepted; CLOSED in Hito 12 M2 for every
   * creation path of this app): this check and the subsequent `create` run
   * inside the same `prisma.$transaction`, but Postgres's default `READ
   * COMMITTED` isolation does not by itself stop two concurrent transactions
   * from both reading "no overlap" and both inserting. Callers now take
   * {@link bookingRepository.lockResourceForBooking} first, which serializes
   * them per resource (measured: 15/15 rounds of 12 parallel creations
   * double-booked before, see `docs/hitos/12b_m2_prepilot_hardening.md`). A
   * writer that does NOT take the lock is still unprotected; only a Postgres
   * exclusion constraint would cover it.
   *
   * `excludeBookingId` (Hito 26d): the booking being moved, so it never
   * collides with its own current slot.
   */
  findOverlapping(
    resourceId: string,
    startTime: Date,
    endTime: Date,
    client: BookingClient = prisma,
    excludeBookingId?: string,
  ): Promise<Booking[]> {
    return client.booking.findMany({
      where: {
        resourceId,
        ...(excludeBookingId !== undefined ? { id: { not: excludeBookingId } } : {}),
        status: { in: [...ACTIVE_BOOKING_STATUSES] },
        startTime: { lt: endTime },
        endTime: { gt: startTime },
      },
    });
  },

  /**
   * Time-off periods of `resourceId` overlapping `[startTime, endTime)` (Hito
   * 21c). Same strict comparison as {@link bookingRepository.findOverlapping},
   * so a booking that ends exactly when the time off starts is accepted. Read
   * inside the booking transaction, after the per-resource lock.
   */
  findOverlappingTimeOff(
    resourceId: string,
    startTime: Date,
    endTime: Date,
    client: TimeOffClient = prisma,
  ): Promise<ResourceTimeOff[]> {
    return client.resourceTimeOff.findMany({
      where: { resourceId, startTime: { lt: endTime }, endTime: { gt: startTime } },
    });
  },
};
