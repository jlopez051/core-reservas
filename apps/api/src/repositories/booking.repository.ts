import type { Booking, BookingStatus, Prisma } from "@prisma/client";
import { prisma } from "./prisma-client";
import { ACTIVE_BOOKING_STATUSES } from "../validation/booking.rules";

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
  transaction<T>(fn: (client: BookingClient) => Promise<T>): Promise<T> {
    return prisma.$transaction((tx) => fn(tx));
  },

  create(data: BookingCreateData, client: BookingClient = prisma): Promise<Booking> {
    return client.booking.create({ data });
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
   * Only `status` is ever updated via this repository — `PATCH` is the
   * sole write path after creation, and it only accepts `{ status }`.
   *
   * Hito 9, Fase A: compare-and-swap, not a blind `UPDATE`.
   * `currentStatus` must be the status `booking.service.ts` just read for
   * this booking; the `WHERE id AND status = currentStatus` clause
   * (`updateMany`, not `update`) makes the write atomic against a second
   * Operator racing the SAME booking between that read and this write —
   * see `docs/hitos/cto-memo-hito9-blueprint-architecture.md`, Finding
   * point 3, for the exact race this closes (previously: two
   * near-simultaneous `PATCH`es on the same `PENDING` booking could both
   * pass `isValidStatusTransition` against their own stale read and both
   * write, silently overwriting one another with no `409` ever raised).
   *
   * Returns `null` when the compare-and-swap did not apply (`count ===
   * 0`) — i.e. some other write already changed `status` between the
   * caller's read and this call. Deliberately does NOT throw here: every
   * other domain error (`ConflictError`, etc.) in this codebase is raised
   * by the service layer, not the repository (see `booking.service.ts`),
   * and this keeps that boundary intact.
   */
  async updateStatus(id: string, currentStatus: BookingStatus, newStatus: BookingStatus): Promise<Booking | null> {
    const result = await prisma.booking.updateMany({
      where: { id, status: currentStatus },
      data: { status: newStatus },
    });
    if (result.count === 0) {
      return null;
    }
    return prisma.booking.findUnique({ where: { id } });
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
   * KNOWN RACE CONDITION (accepted by the founder for this MVP): this
   * check and the subsequent `create` run inside the same
   * `prisma.$transaction`, but Postgres's default `READ COMMITTED`
   * isolation does not itself prevent two concurrent transactions from
   * both reading "no overlap" and then both inserting — a genuine
   * exclusion constraint (explicitly out of scope for Hito 4) would be
   * needed to close that window completely. Acceptable for this MVP's
   * expected load; documented again in `docs/hitos/04_user_booking_crud.md`.
   */
  findOverlapping(
    resourceId: string,
    startTime: Date,
    endTime: Date,
    client: BookingClient = prisma,
  ): Promise<Booking[]> {
    return client.booking.findMany({
      where: {
        resourceId,
        status: { in: [...ACTIVE_BOOKING_STATUSES] },
        startTime: { lt: endTime },
        endTime: { gt: startTime },
      },
    });
  },
};
