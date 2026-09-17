import { z } from "zod";
import { isUrlSafeSlug } from "../validation/tenant.rules";

/**
 * Request DTO schema for `POST /api/auth/login`.
 *
 * `Operator.email` is only unique per-tenant (`@@unique([tenantId, email])`
 * in prisma/schema.prisma), not globally — two different tenants could have
 * an operator with the same email. The login request must therefore also
 * identify the tenant to disambiguate; `tenantSlug` is used (rather than a
 * raw `tenantId` UUID) since it is the value a human operator would
 * plausibly know/type (mirrors `Tenant.slug`, see `tenant.rules.ts`).
 */
export const loginSchema = z.object({
  tenantSlug: z
    .string()
    .min(1, "tenantSlug is required")
    .refine(isUrlSafeSlug, "tenantSlug must be lowercase alphanumeric with single hyphens"),
  email: z.string().min(1, "email is required"),
  password: z.string().min(1, "password is required"),
});

export type LoginInput = z.infer<typeof loginSchema>;
