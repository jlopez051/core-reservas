import { z } from "zod";
import { hasOpenBeforeClose, isValidBusinessHoursShape } from "../validation/tenant.rules";

/** Limits of the business profile form (Hito 26b). Mirrored by hand in `apps/web/app/(dashboard)/settings/profile-section.tsx`. */
export const TENANT_PROFILE_LIMITS = { name: 80 } as const;

type WeeklyHours = Record<string, { open: string; close: string } | null>;

/**
 * Request DTO for `PATCH /api/tenants/:id/profile` (Hito 26b): the fields a
 * `TENANT_ADMIN` sets up after the business is created — name and opening
 * hours. Before this, only the platform key could change them. `.strict()`:
 * slug, timezone, colours, `whatsappNumber` (the future bot's number, set by
 * `scripts/create-tenant.ts`) and anything else are rejected.
 */
export const tenantProfileSchema = z
  .object({
    name: z.string().trim().min(1, "name is required").max(TENANT_PROFILE_LIMITS.name, "name is too long"),
    businessHours: z
      .record(z.string(), z.unknown())
      .refine(isValidBusinessHoursShape, {
        message: "businessHours must map weekdays (mon..sun) to either null or { open: 'HH:mm', close: 'HH:mm' }",
      })
      .refine((hours) => hasOpenBeforeClose(hours as WeeklyHours), { message: "each day must close after it opens" }),
  })
  .strict();

export type TenantProfileInput = z.infer<typeof tenantProfileSchema>;
