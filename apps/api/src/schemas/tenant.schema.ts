import { z } from "zod";
import { isReservedSlug, isUrlSafeSlug, isValidBusinessHoursShape, isValidHexColor } from "../validation/tenant.rules";

/**
 * Request DTO schemas for `/api/tenants`. These validate the *shape* of the
 * HTTP request body (types, required fields, format) before it ever reaches
 * `tenant.service.ts`. See `src/validation/tenant.rules.ts` for the shared
 * format rules also re-checked by the service layer.
 */

const businessHoursSchema = z
  .record(z.string(), z.unknown())
  .refine(isValidBusinessHoursShape, {
    message:
      "businessHours must map weekdays (mon..sun) to either null or { open: 'HH:mm', close: 'HH:mm' }",
  });

export const createTenantSchema = z.object({
  name: z.string().min(1, "name is required"),
  slug: z
    .string()
    .min(1, "slug is required")
    .refine(isUrlSafeSlug, "slug must be lowercase alphanumeric with single hyphens (e.g. 'acme-salon')")
    .refine((slug) => !isReservedSlug(slug), {
      message: "slug is reserved and cannot be used (conflicts with an existing dashboard route).",
    }),
  logoUrl: z.string().url("logoUrl must be a valid URL").nullable().optional(),
  primaryColor: z.string().refine(isValidHexColor, "primaryColor must be a valid hex color (e.g. '#1a2b3c')"),
  secondaryColor: z.string().refine(isValidHexColor, "secondaryColor must be a valid hex color (e.g. '#1a2b3c')"),
  timezone: z.string().min(1, "timezone is required"),
  businessHours: businessHoursSchema,
  configJson: z.record(z.string(), z.unknown()).optional(),
  whatsappNumber: z.string().min(1, "whatsappNumber is required"),
});

export const updateTenantSchema = createTenantSchema.partial();

/**
 * Request DTO schema for `PATCH /api/tenants/:id/branding` (Hito 7, Tanda
 * 3, Fase 6) — deliberately NARROWER than `updateTenantSchema`: only the 3
 * visual-branding fields a `TENANT_ADMIN` may self-serve edit for their
 * own tenant (see `tenant.routes.ts`/`tenant.controller.ts`). Reuses the
 * EXACT same field definitions/validators as `createTenantSchema`'s
 * `logoUrl`/`primaryColor`/`secondaryColor` (same `isValidHexColor` from
 * `src/validation/tenant.rules.ts`, re-read directly before writing this —
 * root CLAUDE.md section 5), not redefined. `.strict()` so a body with any
 * other field (`slug`, `isActive`, `whatsappNumber`, `businessHours`,
 * `configJson`, or anything else) is rejected with `400
 * VALIDATION_ERROR` — this endpoint can NEVER be used to change anything
 * beyond the 3 branding fields.
 */
export const updateTenantBrandingSchema = z
  .object({
    logoUrl: z.string().url("logoUrl must be a valid URL").nullable(),
    primaryColor: z.string().refine(isValidHexColor, "primaryColor must be a valid hex color (e.g. '#1a2b3c')"),
    secondaryColor: z.string().refine(isValidHexColor, "secondaryColor must be a valid hex color (e.g. '#1a2b3c')"),
  })
  .partial()
  .strict();

export type CreateTenantInput = z.infer<typeof createTenantSchema>;
export type UpdateTenantInput = z.infer<typeof updateTenantSchema>;
export type UpdateTenantBrandingInput = z.infer<typeof updateTenantBrandingSchema>;
