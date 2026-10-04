import { z } from "zod";
import { BookingStatus } from "@prisma/client";
import { isEndAfterStart } from "../validation/booking.rules";
import { isNonBlankName } from "../validation/user.rules";

/**
 * Request DTO schemas for `/api/bookings`. These validate the *shape* of
 * the HTTP request body (types, required fields, format) before it ever
 * reaches `booking.service.ts`. See `src/validation/booking.rules.ts` for
 * the shared format/state-machine rules also re-checked by the service
 * layer.
 *
 * `z.enum(BookingStatus)` (not the deprecated `z.nativeEnum`, per the Zod
 * 4.6.5 API actually installed in this repo — see `node_modules/zod/v4/classic/schemas.d.ts`)
 * accepts the Prisma-generated TS enum object directly.
 *
 * `updateBookingSchema` is `.strict()` and only accepts `status` plus the
 * REQUIRED `expectedStatus` — no other `Booking` field (`startTime`,
 * `endTime`, `resourceId`, etc.) is editable via this `PATCH`; the time moves
 * through `PATCH /api/bookings/:id/time` (Hito 26d). A body
 * containing any other field, or lacking `expectedStatus`, is rejected with
 * `400 VALIDATION_ERROR` by `validateBody`.
 *
 * Hito 9, `expectedStatus` (founder-mandated): the status the caller's UI
 * was SHOWING when the operator decided. It is the base of the
 * compare-and-swap in `booking.service.ts#updateBookingStatus`, so one
 * operator can never blindly overwrite another operator's decision (e.g.
 * "Rechazar" on a stale card of a booking someone else already confirmed).
 * Deliberately required, with no default: a client that does not state
 * what it saw cannot be protected.
 *
 * Hito 9 fix (`09g`): `createBookingSchema` accepts an OPTIONAL `contactName`
 * (the name this booking was made under). When omitted, `booking.service.ts`
 * snapshots the chosen `User`'s name — see
 * `validation/booking-contact-name.rules.ts`.
 *
 * `tenantId` is deliberately NOT a field on `createBookingSchema` (Hito 5):
 * the acting Operator's own `tenantId` (from `req.auth`) is always the
 * source of truth — see `booking.controller.ts`. Any `tenantId` a client
 * still sends is silently dropped by Zod's default "strip unknown keys"
 * behavior (this schema is intentionally not `.strict()`), per the
 * founder's "ignore, don't fail" instruction.
 */

export const createBookingSchema = z
  .object({
    userId: z.string().uuid("userId must be a valid UUID."),
    contactName: z.string().refine(isNonBlankName, { message: "contactName must not be blank." }).optional(),
    resourceId: z.string().uuid("resourceId must be a valid UUID."),
    serviceId: z.string().uuid("serviceId must be a valid UUID."),
    startTime: z.coerce.date({ error: "startTime must be a valid ISO 8601 date-time string." }),
    endTime: z.coerce.date({ error: "endTime must be a valid ISO 8601 date-time string." }),
  })
  .refine((data) => isEndAfterStart(data.startTime, data.endTime), {
    message: "endTime must be strictly after startTime.",
    path: ["endTime"],
  });

export const updateBookingSchema = z
  .object({
    status: z.enum(BookingStatus, "status must be one of PENDING, CONFIRMED, CANCELLED, COMPLETED, NO_SHOW."),
    expectedStatus: z.enum(
      BookingStatus,
      "expectedStatus is required and must be one of PENDING, CONFIRMED, CANCELLED, COMPLETED, NO_SHOW.",
    ),
  })
  .strict();

/**
 * `PATCH /api/bookings/:id/time` (Hito 26d): the new start and the start the
 * caller's UI showed (`expectedStartTime`, same optimistic-concurrency idea
 * as `expectedStatus`). The end is derived on the server (same duration).
 */
export const rescheduleBookingSchema = z
  .object({
    startTime: z.coerce.date({ error: "startTime must be a valid ISO 8601 date-time string." }),
    expectedStartTime: z.coerce.date({ error: "expectedStartTime must be a valid ISO 8601 date-time string." }),
  })
  .strict();

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type UpdateBookingInput = z.infer<typeof updateBookingSchema>;
export type RescheduleBookingInput = z.infer<typeof rescheduleBookingSchema>;
