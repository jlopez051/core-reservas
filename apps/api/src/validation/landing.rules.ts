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
  // Hito 21d
  highlights: 4,
  highlightTitle: 60,
  highlightText: 140,
  serviceDescriptions: 100,
  serviceDescription: 160,
  teamProfiles: 100,
  teamRole: 60,
  teamBio: 500,
  testimonials: 6,
  testimonialQuote: 300,
  testimonialAuthor: 60,
  entityId: 64,
  // Hito 24a
  whatsapp: 30,
  bookLabel: 30,
  sectionTitle: 60,
  // Hito 24c
  announcementText: 140,
  pages: 3,
  pageSlug: 40,
  pageTitle: 60,
  pageBody: 6000,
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
    contact: { address: null, mapsUrl: null, phone: null, whatsapp: null, email: null, social: [] },
    faq: [],
    seo: { description: null },
    highlights: [],
    serviceDescriptions: [],
    teamProfiles: [],
    testimonials: [],
    wording: { bookLabel: null, sectionTitles: [] },
    design: createDefaultLandingDesign(),
    announcement: { text: null, endsOn: null },
    heroActions: createDefaultHeroActions(),
    pages: [],
  };
}

/** Hito 24b: every design choice on "what the Mood does", i.e. the page as it looked before. */
export function createDefaultHeroActions(): LandingConfig["heroActions"] {
  return { primary: "book", secondary: "services", showNextSlot: false };
}

/** Hito 24c: lowercase words joined by single hyphens (`horarios-de-verano`), as in the page's URL. */
export function isPageSlug(value: string): boolean {
  return value.length <= LANDING_LIMITS.pageSlug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

/** Hito 24c: a real calendar day written `YYYY-MM-DD` (`2026-02-30` is rejected). */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function createDefaultLandingDesign(): LandingConfig["design"] {
  return { fontPair: "mood", hero: "mood", servicesLayout: "mood", teamLayout: "mood", sectionTones: [] };
}

/**
 * `true` for a phone in international format that `https://wa.me/<digits>` can open: a leading `+`, then
 * 8 to 15 digits (E.164), with optional spaces, dots or dashes between them. A number without its country
 * code would open a chat with the wrong person, so it is rejected instead of guessed.
 */
export function isInternationalPhone(value: string): boolean {
  if (!/^\+[\d\s.-]+$/.test(value)) {
    return false;
  }
  const digits = value.replace(/\D/g, "").length;
  return digits >= 8 && digits <= 15;
}

/**
 * Brings a landing saved by an OLDER editor up to the current shape before it is validated (Hito 21d added
 * sections and lists): every missing section id is inserted, visible, right after the section that precedes
 * it in {@link LANDING_SECTION_IDS} (so "highlights" lands after "about" in a tenant's own order), and a
 * missing new list becomes `[]`. Anything that is not a plain object is returned untouched for the schema to
 * reject. Without this, every landing published before Hito 21d would fail validation and fall back to
 * "unpublished".
 */
export function upgradeStoredLanding(value: unknown): unknown {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return value;
  }
  const landing = { ...(value as Record<string, unknown>) };
  for (const key of ["highlights", "serviceDescriptions", "teamProfiles", "testimonials"] as const) {
    if (!(key in landing)) {
      landing[key] = [];
    }
  }
  if (Array.isArray(landing.sections)) {
    const sections: unknown[] = [...landing.sections];
    const idOf = (section: unknown) =>
      section !== null && typeof section === "object" ? (section as { id?: unknown }).id : undefined;
    LANDING_SECTION_IDS.forEach((id, order) => {
      if (sections.some((section) => idOf(section) === id)) {
        return;
      }
      const previousId = LANDING_SECTION_IDS[order - 1];
      const previousIndex = previousId === undefined ? -1 : sections.findIndex((section) => idOf(section) === previousId);
      sections.splice(previousIndex + 1, 0, { id, visible: true });
    });
    landing.sections = sections;
  }
  return landing;
}
