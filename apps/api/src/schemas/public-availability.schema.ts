import { z } from "zod";

/**
 * Query of `GET /api/public/tenants/:slug/availability` (Hito 22a). Strict:
 * any other key is a `400`. `date` is a local calendar date of the business.
 */
export const publicAvailabilityQuerySchema = z
  .object({
    resourceId: z.string().uuid("resourceId must be a valid UUID."),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD."),
  })
  .strict();

export type PublicAvailabilityQuery = z.infer<typeof publicAvailabilityQuerySchema>;
