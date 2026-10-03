import type { LandingConfig, LandingSectionId } from "@/types/public";
import { customSectionTitle } from "@/lib/landing";
import { copy, type PortalCopyKey } from "@/lib/public-copy";

/**
 * The words of the landing's fixed texts (Hito 24a): the tenant's own wording when it wrote one
 * (`LandingConfig.wording`), else the default copy. One place, so the section heading, the top navigation and
 * the editor's placeholders always agree.
 */

const SECTION_TITLE_KEYS: Record<LandingSectionId, PortalCopyKey> = {
  services: "landing.services.title",
  products: "landing.products.title",
  about: "landing.about.title",
  highlights: "landing.highlights.title",
  team: "landing.team.title",
  gallery: "landing.gallery.title",
  testimonials: "landing.testimonials.title",
  hours: "landing.hours.title",
  contact: "landing.contact.title",
  faq: "landing.faq.title",
};

/** Heading a section shows when the tenant did not rename it. */
export function defaultSectionTitle(id: LandingSectionId): string {
  return copy(SECTION_TITLE_KEYS[id]);
}

/** Heading of a section on the page. */
export function sectionTitle(landing: Pick<LandingConfig, "wording">, id: LandingSectionId): string {
  return customSectionTitle(landing, id) ?? defaultSectionTitle(id);
}

/** Label of a section in the top navigation: the tenant's title, or a short default ("Contacto"). */
export function navLabel(landing: Pick<LandingConfig, "wording">, id: LandingSectionId): string {
  return customSectionTitle(landing, id) ?? (id === "contact" ? copy("landing.nav.contact") : defaultSectionTitle(id));
}

/** Text of every general "book" button of the landing and its pages. */
export function bookLabel(landing: Pick<LandingConfig, "wording"> | null): string {
  return landing?.wording.bookLabel ?? copy("landing.cta.book");
}
