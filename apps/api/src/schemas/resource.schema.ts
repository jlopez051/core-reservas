import { z } from "zod";
import { isNonBlankName } from "../validation/resource.rules";
import { TIME_OFF_REASON_MAX_LENGTH, isValidWorkingHours } from "../validation/resource-availability.rules";

/**
 * Request DTO schemas for `/api/resources`. These validate the *shape* of
 * the HTTP request body (types, required fields, format) before it ever
 * reaches `resource.service.ts`. See `src/validation/resource.rules.ts` for
 * the shared format rules also re-checked by the service layer.
 */

/**
 * `tenantId` is deliberately NOT a field here (Hito 5): the acting
 * Operator's own `tenantId` (from `req.auth`, set by
 * `middleware/authenticate.ts`) is always the source of truth — see
 * `resource.controller.ts`. Any `tenantId` a client still sends in the body
 * is ignored, not validated (see `validateBody`, which strips unknown keys
 * only if `.strict()`'d — this schema intentionally is NOT `.strict()`, so
 * an extra `tenantId` in the body is silently dropped by Zod rather than
 * rejected with 400, per the founder's "ignore, don't fail" instruction).
 */
export const createResourceSchema = z.object({
  name: z.string().min(1, "name is required").refine(isNonBlankName, "name must not be blank"),
  /** Hito 21c. Defaults to `PERSON` in the database. */
  kind: z.enum(["PERSON", "SPACE"], "kind must be 'PERSON' or 'SPACE'").optional(),
});

/** Hito 21c: own weekly hours; `null` = "same as the business". */
const workingHoursSchema = z
  .record(z.string(), z.unknown())
  .refine(isValidWorkingHours, {
    message:
      "workingHours must map weekdays (mon..sun) to null or { open: 'HH:mm', close: 'HH:mm' } with close after open, and open at least one day",
  })
  .nullable();

export const updateResourceSchema = createResourceSchema.partial().extend({
  workingHours: workingHoursSchema.optional(),
  /** Hito 21c: replaces the offered services. `[]` = offers every service. */
  serviceIds: z.array(z.string().uuid("serviceIds must be UUIDs.")).max(200).optional(),
});

/** `POST /api/resources/:id/time-off` (Hito 21c). */
export const createTimeOffSchema = z.object({
  startTime: z.coerce.date({ error: "startTime must be a valid ISO 8601 date-time string." }),
  endTime: z.coerce.date({ error: "endTime must be a valid ISO 8601 date-time string." }),
  reason: z.string().trim().max(TIME_OFF_REASON_MAX_LENGTH, `reason must be at most ${TIME_OFF_REASON_MAX_LENGTH} characters.`).optional(),
});

export type CreateResourceInput = z.infer<typeof createResourceSchema>;
export type UpdateResourceInput = z.infer<typeof updateResourceSchema>;
export type CreateTimeOffInput = z.infer<typeof createTimeOffSchema>;
