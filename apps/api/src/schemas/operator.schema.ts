import { z } from "zod";
import { isValidEmail, isValidPassword } from "../validation/operator.rules";

/**
 * Request DTO schemas for `/api/operators`. These validate the *shape* of
 * the HTTP request body (types, required fields, format) before it ever
 * reaches `operator.service.ts`. See `src/validation/operator.rules.ts` for
 * the shared format rules also re-checked by the service layer.
 *
 * `tenantId` is deliberately NOT a field on either schema: the acting
 * `Operator`'s own `tenantId` (from `req.auth`, set by `middleware/authenticate.ts`)
 * is always the source of truth for which tenant a new/updated `Operator`
 * belongs to — see `operator.controller.ts`. A client-supplied `tenantId`
 * would let a `TENANT_ADMIN` create operators in a tenant that isn't their
 * own, so it is not even an accepted input.
 */

export const createOperatorSchema = z.object({
  email: z.string().min(1, "email is required").refine(isValidEmail, "email must be a valid email address"),
  password: z
    .string()
    .min(1, "password is required")
    .refine(isValidPassword, "password must be at least 8 characters"),
  role: z.enum(["TENANT_ADMIN", "TENANT_STAFF"], "role must be 'TENANT_ADMIN' or 'TENANT_STAFF'"),
});

export const updateOperatorSchema = z
  .object({
    email: z.string().min(1, "email is required").refine(isValidEmail, "email must be a valid email address"),
    password: z
      .string()
      .min(1, "password is required")
      .refine(isValidPassword, "password must be at least 8 characters"),
    role: z.enum(["TENANT_ADMIN", "TENANT_STAFF"], "role must be 'TENANT_ADMIN' or 'TENANT_STAFF'"),
    isActive: z.boolean(),
    /** Hito 21c: name shown in the team list; `null` clears it (email is shown). */
    displayName: z.string().trim().min(1, "displayName must not be blank").max(80, "displayName must be at most 80 characters").nullable(),
    /** Hito 21c: the resource this account works as; `null` unlinks it. */
    resourceId: z.string().uuid("resourceId must be a valid UUID.").nullable(),
  })
  .partial()
  .strict();

export type CreateOperatorInput = z.infer<typeof createOperatorSchema>;
export type UpdateOperatorInput = z.infer<typeof updateOperatorSchema>;
