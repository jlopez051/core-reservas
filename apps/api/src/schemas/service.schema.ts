import { z } from "zod";
import { isNonBlankName, isNonNegativePrice, isPositiveIntegerDuration } from "../validation/service.rules";
import { optionalDescription, optionalImageUrl } from "./product.schema";

/** Hito 23a: max length of `Service.description`. */
export const SERVICE_DESCRIPTION_MAX = 2000;

/**
 * Request DTO schemas for `/api/services`. These validate the *shape* of
 * the HTTP request body (types, required fields, format) before it ever
 * reaches `service.service.ts`. See `src/validation/service.rules.ts` for
 * the shared format rules also re-checked by the service layer.
 */

/**
 * `tenantId` is deliberately NOT a field here (Hito 5): the acting
 * Operator's own `tenantId` (from `req.auth`) is always the source of
 * truth — see `service.controller.ts`. Any `tenantId` a client still sends
 * is silently dropped by Zod's default "strip unknown keys" behavior (this
 * schema is intentionally not `.strict()`), per the founder's
 * "ignore, don't fail" instruction — same as `resource.schema.ts`.
 */
export const createServiceSchema = z.object({
  name: z.string().min(1, "name is required").refine(isNonBlankName, "name must not be blank"),
  durationMin: z
    .number()
    .refine(isPositiveIntegerDuration, "durationMin must be a positive integer (minutes)"),
  price: z.number().refine(isNonNegativePrice, "price must be >= 0"),
  /** Hito 23a: shown on the service sheet. */
  description: optionalDescription(SERVICE_DESCRIPTION_MAX).optional(),
  imageUrl: optionalImageUrl.optional(),
});

export const updateServiceSchema = createServiceSchema.partial();

export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;
