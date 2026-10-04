import { z } from "zod";

/**
 * `POST /api/public/bookings/:token/reschedule` body (Hito 26d): only the new
 * start. The end, resource and service come from the booking itself, never
 * from the request. `.strict()`: any other field is a `400`.
 */
export const rescheduleManagedBookingSchema = z
  .object({
    startTime: z.coerce.date({ error: "startTime must be a valid ISO 8601 date-time string." }),
  })
  .strict();

export type RescheduleManagedBookingInput = z.infer<typeof rescheduleManagedBookingSchema>;
