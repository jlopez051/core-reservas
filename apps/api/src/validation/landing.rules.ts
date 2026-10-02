import {
  LANDING_REQUIRED_SECTION_IDS,
  LANDING_SECTION_IDS,
  type LandingConfig,
  type LandingSection,
} from "@core-reservas/types";

/**
 * Format rules for the per-tenant landing page (Hito 20d,
 * `docs/hitos/20d_landing_negocio_spec.md` section 4). Pure functions, no
 * Express/Prisma — shared by `schemas/landing.schema.ts` (HTTP boundary) and
 * `services/landing.service.ts` (defense in depth + reading stored data).
 */

/** Max lengths/counts. Text is plain text; the limits keep the public DTO
 * small and the rendered page readable on mobile. */
export const LANDING_LIMITS = {
  headline: 80,
  subheadline: 160,
  aboutText: 1200,
  galleryItems: 6,
  imageAlt: 120,
  address: 200,
  phone: 30,
  email: 254,
  socialLinks: 4,
  faqItems: 8,
  faqQuestion: 120,
  faqAnswer: 600,
  seoDescription: 160,
  url: 2048,
} as const;

/**
 * `true` only for an absolute `https://` URL with a host. Rejects `http:`,
 * `javascript:`, `data:` and relative URLs: every URL in the landing ends up
 * in an `href`/`src` on a public page, so only one safe scheme is allowed.
 */
export function isHttpsUrl(value: string): boolean {
  if (value.length > LANDING_LIMITS.url) {
    return false;
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.length > 0;
  } catch {
    return false;
  }
}

/**
 * `true` when `sections` lists every {@link LANDING_SECTION_IDS} id exactly
 * once (any order) and every required section (`services`, `hours`) is
 * visible.
 */
export function isValidLandingSections(sections: readonly LandingSection[]): boolean {
  if (sections.length !== LANDING_SECTION_IDS.length) {
    return false;
  }
  const seen = new Set(sections.map((section) => section.id));
  if (seen.size !== LANDING_SECTION_IDS.length || !LANDING_SECTION_IDS.every((id) => seen.has(id))) {
    return false;
  }
  return sections.every((section) => section.visible || !LANDING_REQUIRED_SECTION_IDS.includes(section.id));
}

/** The landing a tenant gets before ever saving one: unpublished, every
 * section visible in the default order, no content. */
export function createDefaultLandingConfig(): LandingConfig {
  return {
    enabled: false,
    sections: LANDING_SECTION_IDS.map((id) => ({ id, visible: true })),
    hero: { headline: null, subheadline: null },
    about: null,
    gallery: [],
    contact: { address: null, mapsUrl: null, phone: null, email: null, social: [] },
    faq: [],
    seo: { description: null },
  };
}
