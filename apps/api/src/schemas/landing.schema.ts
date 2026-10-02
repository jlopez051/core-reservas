import { z } from "zod";
import { LANDING_SECTION_IDS, LANDING_SOCIAL_NETWORKS, type LandingConfig } from "@core-reservas/types";
import { createDefaultLandingConfig, isHttpsUrl, isValidLandingSections, LANDING_LIMITS } from "../validation/landing.rules";

/**
 * Request DTO schema for `PATCH /api/tenants/:id/landing` (Hito 20d). Also used
 * by `services/landing.service.ts` to re-validate what is STORED in
 * `Tenant.configJson.landing` before it is ever sent on the public DTO —
 * stored JSON is never trusted.
 *
 * Full replace despite the `PATCH` verb (same verb as `/branding`): the editor always sends the whole
 * landing, so there is no partial-merge ambiguity on nested arrays.
 * `.strict()` everywhere: an unknown key is a `400`, never silently stored.
 */

const httpsUrl = z.string().trim().refine(isHttpsUrl, "must be an absolute https:// URL");

/** Plain text, trimmed, `""` normalized to `null`. */
function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((value) => (value === null || value.length === 0 ? null : value));
}

function requiredText(max: number) {
  return z.string().trim().min(1).max(max);
}

export const landingConfigSchema = z
  .object({
    enabled: z.boolean(),
    sections: z
      .array(z.object({ id: z.enum(LANDING_SECTION_IDS), visible: z.boolean() }).strict())
      .refine(isValidLandingSections, {
        message: "sections must list every section id exactly once; 'services' and 'hours' must stay visible",
      }),
    hero: z
      .object({
        headline: optionalText(LANDING_LIMITS.headline),
        subheadline: optionalText(LANDING_LIMITS.subheadline),
      })
      .strict(),
    about: z
      .object({
        text: requiredText(LANDING_LIMITS.aboutText),
        imageUrl: httpsUrl.nullable(),
      })
      .strict()
      .nullable(),
    gallery: z
      .array(z.object({ url: httpsUrl, alt: requiredText(LANDING_LIMITS.imageAlt) }).strict())
      .max(LANDING_LIMITS.galleryItems),
    contact: z
      .object({
        address: optionalText(LANDING_LIMITS.address),
        mapsUrl: httpsUrl.nullable(),
        phone: optionalText(LANDING_LIMITS.phone),
        email: z.preprocess(
          (value) => (typeof value === "string" && value.trim().length === 0 ? null : value),
          z.string().trim().max(LANDING_LIMITS.email).pipe(z.email()).nullable(),
        ),
        social: z
          .array(z.object({ network: z.enum(LANDING_SOCIAL_NETWORKS), url: httpsUrl }).strict())
          .max(LANDING_LIMITS.socialLinks),
      })
      .strict(),
    faq: z
      .array(
        z
          .object({
            question: requiredText(LANDING_LIMITS.faqQuestion),
            answer: requiredText(LANDING_LIMITS.faqAnswer),
          })
          .strict(),
      )
      .max(LANDING_LIMITS.faqItems),
    seo: z.object({ description: optionalText(LANDING_LIMITS.seoDescription) }).strict(),
  })
  .strict();

export type LandingConfigInput = z.infer<typeof landingConfigSchema>;

/**
 * Reads `Tenant.configJson.landing` (`Prisma.JsonValue | null`, never
 * trusted) through {@link landingConfigSchema}. Anything missing or invalid
 * (never saved, a hand-edited row, an older shape) falls back to
 * {@link createDefaultLandingConfig} — i.e. an UNPUBLISHED landing, so a
 * corrupt row can never put unvalidated text on the public page.
 */
export function readLandingConfig(configJson: unknown): LandingConfig {
  if (configJson === null || typeof configJson !== "object" || Array.isArray(configJson)) {
    return createDefaultLandingConfig();
  }
  const parsed = landingConfigSchema.safeParse((configJson as Record<string, unknown>).landing);
  return parsed.success ? parsed.data : createDefaultLandingConfig();
}
