import { z } from "zod";
import { isNonBlankName } from "../validation/resource.rules";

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
});

export const updateResourceSchema = createResourceSchema.partial();

export type CreateResourceInput = z.infer<typeof createResourceSchema>;
export type UpdateResourceInput = z.infer<typeof updateResourceSchema>;
