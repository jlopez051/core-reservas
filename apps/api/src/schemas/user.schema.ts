import { z } from "zod";
import { isNonBlankName, isValidPhoneNumber } from "../validation/user.rules";

/**
 * Request DTO schemas for `/api/users`. These validate the *shape* of the
 * HTTP request body (types, required fields, format) before it ever reaches
 * `user.service.ts`. See `src/validation/user.rules.ts` for the shared
 * format rules also re-checked by the service layer.
 *
 * `phoneNumber` is intentionally NOT part of `updateUserSchema` — it is not
 * editable via API in this hito (Hito 4 decision). The schema is `.strict()`
 * so a body that tries to sneak in `phoneNumber` (or any other field) is
 * rejected with `400 VALIDATION_ERROR` by `validateBody`, rather than
 * silently ignored.
 */

/**
 * `tenantId` is deliberately NOT a field here (Hito 5): the acting
 * Operator's own `tenantId` (from `req.auth`) is always the source of
 * truth — see `user.controller.ts`. Any `tenantId` a client still sends is
 * silently dropped by Zod's default "strip unknown keys" behavior (this
 * schema is intentionally not `.strict()`), per the founder's
 * "ignore, don't fail" instruction.
 */
export const createUserSchema = z.object({
  name: z.string().min(1, "name is required").refine(isNonBlankName, "name must not be blank"),
  phoneNumber: z
    .string()
    .min(1, "phoneNumber is required")
    .refine(isValidPhoneNumber, "phoneNumber must be digits only, optionally prefixed with '+' (6-15 digits)"),
});

export const updateUserSchema = z
  .object({
    name: z.string().min(1, "name is required").refine(isNonBlankName, "name must not be blank"),
  })
  .strict();

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
