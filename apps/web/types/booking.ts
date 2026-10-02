/**
 * Hand-picked DTO matching the JSON shape `GET/POST/PATCH /api/bookings`
 * returns (mirrors `prisma/schema.prisma#Booking`). Deliberately NOT
 * importing `@prisma/client`'s `Booking`/`BookingStatus` types into
 * `apps/web` — same convention `types/resource.ts`/`types/service.ts`
 * already established in Hito 7 Tanda 1; `BookingStatus` below is a local
 * string-union mirror of `prisma/schema.prisma#BookingStatus` instead.
 *
 * IMPORTANT (verified against `apps/api/src/repositories/booking.repository.ts`
 * — `findMany()`/`findById()` never pass Prisma's `include`): this DTO only
 * ever carries `userId`/`resourceId`/`serviceId` as raw foreign keys, NEVER
 * nested `user`/`resource`/`service` objects or names. Rendering a client's
 * name, a resource's name, or a service's name/price next to a `Booking`
 * always goes through `lib/booking-lookups.ts`'s `Map<id, Dto>` lookups
 * built from the tenant's separately-loaded `User[]`/`Resource[]`/`Service[]`
 * lists — never a nested field on this type, because there isn't one.
 */
export type BookingStatus = "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";

export interface BookingDto {
  id: string;
  tenantId: string;
  userId: string;
  resourceId: string;
  serviceId: string;
  /** Name typed for THIS booking (Hito 9 fix, `docs/hitos/09g_fix_booking_name.md`;
   * `Booking.contactName String?`). `null` for bookings created before the column
   * existed. NEVER render `user.name` directly next to a booking: a `User` is shared by
   * every booking made with the same phone number, so its name may belong to an earlier
   * one — always go through `lib/booking-lookups.ts#getBookingClientName`
   * (`contactName ?? user.name`). PII: never log it. */
  contactName: string | null;
  /** ISO 8601 string — `Date` serializes to this over JSON. */
  startTime: string;
  /** ISO 8601 string — `Date` serializes to this over JSON. */
  endTime: string;
  status: BookingStatus;
  /** ISO 8601 string — `Date` serializes to this over JSON. */
  createdAt: string;
  /** ISO 8601 string — `Date` serializes to this over JSON. */
  updatedAt: string;
}

/**
 * Body of `PATCH /api/bookings/:id` (mirrors `apps/api/src/schemas/booking.schema.ts#updateBookingSchema`,
 * `.strict()`). BOTH fields are required by the backend (Hito 9, `expectedStatus`):
 * `expectedStatus` MUST be the status the UI was SHOWING when the operator decided
 * (the card/row the click came from), never a value re-read from the server just
 * before sending — that is what lets the backend reject (`409`) a decision taken on
 * stale information instead of blindly overwriting another operator's.
 */
export interface BookingStatusUpdatePayload {
  /** Target status. */
  status: BookingStatus;
  /** Status the UI showed when the operator decided. */
  expectedStatus: BookingStatus;
}

/**
 * Outcome of an operator-initiated status transition (Hito 9, Fase B),
 * returned by the dashboard's shared optimistic handler
 * (`app/(dashboard)/page.tsx#handleTransition`) to whichever view fired it
 * (Agenda card / Calendario HoverCard). A discriminated union so views never
 * parse HTTP details: `conflict` means the backend's compare-and-swap
 * answered `409` (someone else already acted on the booking) — the handler
 * has already reverted the optimistic change and re-synced the real state;
 * `error` is any other failure (network, 5xx, validation) after which the
 * previous state was restored. `message` is always final, user-facing copy.
 */
export type BookingTransitionResult =
  | { ok: true; booking: BookingDto }
  | { ok: false; kind: "conflict" | "error"; message: string };

/** Signature of the shared, optimistic status-transition handler. */
export type BookingTransitionHandler = (
  booking: BookingDto,
  nextStatus: BookingStatus,
) => Promise<BookingTransitionResult>;
