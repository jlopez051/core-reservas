import { z } from "zod";
import {
  isReservedSlug,
  isUrlSafeSlug,
  isValidBusinessHoursShape,
  isValidCurrencyCode,
  isValidHexColor,
  MOOD_VALUES,
} from "../validation/tenant.rules";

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
 * 3, Fase 6; extended in Hito 17, gate 4.1 approved, to add
 * `coverImageUrl`/`currencyCode`) — deliberately NARROWER than
 * `updateTenantSchema`: only the 5 fields a `TENANT_ADMIN` may self-serve
 * edit for their own tenant (see `tenant.routes.ts`/`tenant.controller.ts`).
 * Reuses the EXACT same field definitions/validators as
 * `createTenantSchema`'s `logoUrl`/`primaryColor`/`secondaryColor` (same
 * `isValidHexColor` from `src/validation/tenant.rules.ts`, re-read directly
 * before writing this — root CLAUDE.md section 5), not redefined.
 * `coverImageUrl` mirrors `logoUrl` exactly (nullable URL, no host
 * validation). `currencyCode` is a NEW format rule (`isValidCurrencyCode`,
 * same file) since no prior endpoint validated it. `.strict()` so a body
 * with any other field (`slug`, `isActive`, `whatsappNumber`,
 * `businessHours`, `configJson`, or anything else) is rejected with `400
 * VALIDATION_ERROR` — this endpoint can NEVER be used to change anything
 * beyond these 6 fields.
 *
 * `mood` (Hito 17a, `docs/hitos/16c_dev_technical_feasibility.md` section 2):
 * despite living inside `Tenant.configJson` (not a real column — no
 * migration), it is validated here at the HTTP boundary exactly like every
 * other field on this endpoint. `z.enum(MOOD_VALUES)` rather than a
 * `.refine()` (unlike `currencyCode`/hex colors) because the value set is a
 * small closed list, not an open format — `z.enum` gives a precise error
 * listing the 3 valid values for free. `tenant.service.ts#updateTenantBranding`
 * is the one place that merges it into `configJson` without clobbering any
 * other key that object may hold.
 */
export const updateTenantBrandingSchema = z
  .object({
    logoUrl: z.string().url("logoUrl must be a valid URL").nullable(),
    coverImageUrl: z.string().url("coverImageUrl must be a valid URL").nullable(),
    primaryColor: z.string().refine(isValidHexColor, "primaryColor must be a valid hex color (e.g. '#1a2b3c')"),
    secondaryColor: z.string().refine(isValidHexColor, "secondaryColor must be a valid hex color (e.g. '#1a2b3c')"),
    currencyCode: z
      .string()
      .refine(isValidCurrencyCode, "currencyCode must be a 3-letter uppercase ISO 4217 code (e.g. 'EUR')"),
    mood: z.enum(MOOD_VALUES),
    /** Hito 21f: background colours over the Mood (`configJson.theme`); `null` = the Mood's own background. */
    dashboardBackground: z
      .string()
      .refine(isValidHexColor, "dashboardBackground must be a valid hex color (e.g. '#1a2b3c')")
      .nullable(),
    siteBackground: z
      .string()
      .refine(isValidHexColor, "siteBackground must be a valid hex color (e.g. '#1a2b3c')")
      .nullable(),
  })
  .partial()
  .strict();

export type CreateTenantInput = z.infer<typeof createTenantSchema>;
export type UpdateTenantInput = z.infer<typeof updateTenantSchema>;
export type UpdateTenantBrandingInput = z.infer<typeof updateTenantBrandingSchema>;
