import { z } from "zod";
import {
  LANDING_FONT_PAIRS,
  LANDING_HERO_PRIMARY_ACTIONS,
  LANDING_HERO_SECONDARY_ACTIONS,
  LANDING_HERO_VARIANTS,
  LANDING_SECTION_IDS,
  LANDING_SECTION_TONES,
  LANDING_SERVICES_LAYOUTS,
  LANDING_SOCIAL_NETWORKS,
  LANDING_TEAM_LAYOUTS,
  type LandingConfig,
} from "@core-reservas/types";
import {
  createDefaultLandingConfig,
  createDefaultHeroActions,
  createDefaultLandingDesign,
  isHttpsUrl,
  isInternationalPhone,
  isIsoDate,
  isPageSlug,
  isValidLandingSections,
  LANDING_LIMITS,
  upgradeStoredLanding,
} from "../validation/landing.rules";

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

/** Ids of `Service`/`Resource` rows: opaque strings, bounded (never trusted to exist; rendering joins by id). */
const entityId = z.string().trim().min(1).max(LANDING_LIMITS.entityId);

/** Same list keyed by an entity id: duplicates are rejected so the editor and the page agree on one entry. */
function uniqueBy<T>(key: (item: T) => string) {
  return (items: T[]) => new Set(items.map(key)).size === items.length;
}

const landingObjectSchema = z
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
        // Hito 24a. `.default(null)`: contact blocks stored before this field existed stay valid.
        whatsapp: optionalText(LANDING_LIMITS.whatsapp)
          .refine((value) => value === null || isInternationalPhone(value), "must be an international phone (+country code)")
          .default(null),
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
    highlights: z
      .array(
        z
          .object({
            title: requiredText(LANDING_LIMITS.highlightTitle),
            text: optionalText(LANDING_LIMITS.highlightText),
          })
          .strict(),
      )
      .max(LANDING_LIMITS.highlights),
    serviceDescriptions: z
      .array(z.object({ serviceId: entityId, text: requiredText(LANDING_LIMITS.serviceDescription) }).strict())
      .max(LANDING_LIMITS.serviceDescriptions)
      .refine(uniqueBy((item: { serviceId: string }) => item.serviceId), "one description per service"),
    teamProfiles: z
      .array(
        z
          .object({
            resourceId: entityId,
            role: optionalText(LANDING_LIMITS.teamRole),
            photoUrl: httpsUrl.nullable(),
            // Hito 23b. `.default(null)`: profiles stored before this field existed stay valid.
            bio: optionalText(LANDING_LIMITS.teamBio).default(null),
          })
          .strict(),
      )
      .max(LANDING_LIMITS.teamProfiles)
      .refine(uniqueBy((item: { resourceId: string }) => item.resourceId), "one profile per resource"),
    testimonials: z
      .array(
        z
          .object({
            quote: requiredText(LANDING_LIMITS.testimonialQuote),
            author: requiredText(LANDING_LIMITS.testimonialAuthor),
          })
          .strict(),
      )
      .max(LANDING_LIMITS.testimonials),
    // Hito 24a. `.default(...)`: landings stored before this field existed keep the default wording.
    wording: z
      .object({
        bookLabel: optionalText(LANDING_LIMITS.bookLabel),
        sectionTitles: z
          .array(z.object({ id: z.enum(LANDING_SECTION_IDS), title: requiredText(LANDING_LIMITS.sectionTitle) }).strict())
          .max(LANDING_SECTION_IDS.length)
          .refine(uniqueBy((item: { id: string }) => item.id), "one title per section"),
      })
      .strict()
      .default({ bookLabel: null, sectionTitles: [] }),
    // Hito 24b. Closed choices only (no free sizes or colours); `.default(...)`: older landings keep their look.
    design: z
      .object({
        fontPair: z.enum(LANDING_FONT_PAIRS),
        hero: z.enum(LANDING_HERO_VARIANTS),
        servicesLayout: z.enum(LANDING_SERVICES_LAYOUTS),
        teamLayout: z.enum(LANDING_TEAM_LAYOUTS),
        sectionTones: z
          .array(z.object({ id: z.enum(LANDING_SECTION_IDS), tone: z.enum(LANDING_SECTION_TONES) }).strict())
          .max(LANDING_SECTION_IDS.length)
          .refine(uniqueBy((item: { id: string }) => item.id), "one tone per section"),
      })
      .strict()
      .default(createDefaultLandingDesign),
    // Hito 24c. Each with `.default(...)`: older landings get no notice, the usual buttons and no own pages.
    announcement: z
      .object({
        text: optionalText(LANDING_LIMITS.announcementText),
        endsOn: z.string().trim().refine(isIsoDate, "must be a date written YYYY-MM-DD").nullable(),
      })
      .strict()
      .default({ text: null, endsOn: null }),
    heroActions: z
      .object({
        primary: z.enum(LANDING_HERO_PRIMARY_ACTIONS),
        secondary: z.enum(LANDING_HERO_SECONDARY_ACTIONS),
        // Hito 25b: off unless the business turns it on (landings saved before it keep their hero as it was).
        showNextSlot: z.boolean().default(false),
      })
      .strict()
      .default(createDefaultHeroActions),
    pages: z
      .array(
        z
          .object({
            slug: z.string().trim().refine(isPageSlug, "must be lowercase words joined by hyphens"),
            title: requiredText(LANDING_LIMITS.pageTitle),
            body: requiredText(LANDING_LIMITS.pageBody),
            inNav: z.boolean(),
          })
          .strict(),
      )
      .max(LANDING_LIMITS.pages)
      .refine(uniqueBy((item: { slug: string }) => item.slug), "one page per address")
      .default([]),
  })
  .strict()
  .superRefine((landing, ctx) => {
    // A contact button needs the number it opens; two identical buttons side by side say nothing.
    const { primary, secondary } = landing.heroActions;
    for (const [key, action] of [["primary", primary], ["secondary", secondary]] as const) {
      if (action === "whatsapp" && !landing.contact.whatsapp) {
        ctx.addIssue({ code: "custom", path: ["heroActions", key], message: "needs contact.whatsapp" });
      }
      if (action === "call" && !landing.contact.phone) {
        ctx.addIssue({ code: "custom", path: ["heroActions", key], message: "needs contact.phone" });
      }
    }
    if (primary === secondary) {
      ctx.addIssue({ code: "custom", path: ["heroActions", "secondary"], message: "must differ from the main button" });
    }
  });

/**
 * `landingObjectSchema` behind {@link upgradeStoredLanding}: a body (or a stored row) in the pre-Hito 21d
 * shape, without the new sections and lists, is upgraded first instead of rejected, so published landings
 * keep working and a stale editor tab can still save.
 */
export const landingConfigSchema = z.preprocess(upgradeStoredLanding, landingObjectSchema);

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
