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
export type BookingStatus = "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED";

export interface BookingDto {
  id: string;
  tenantId: string;
  userId: string;
  resourceId: string;
  serviceId: string;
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
