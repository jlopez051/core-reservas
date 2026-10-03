import {
  type LandingDesign,
  type LandingHeroActions,
  type LandingPageEntry,
  type LandingSectionTone,
  LANDING_REQUIRED_SECTION_IDS,
  LANDING_SECTION_IDS,
  type LandingConfig,
  type LandingSection,
  type LandingSectionId,
  type LandingSocialNetwork,
} from "@core-reservas/types";

/**
 * Editor state of `/settings/landing` (Hito 20d). Every nullable field of {@link LandingConfig} is a plain
 * string here (`""` = empty) so inputs stay controlled; {@link fromDraft} turns it back into the exact body
 * `PATCH /api/tenants/:id/landing` expects. Pure and unit-tested (`lib/landing-draft.test.ts`).
 *
 * The limits mirror `apps/api/src/validation/landing.rules.ts#LANDING_LIMITS` BY HAND (apps/web and
 * apps/api do not share runtime code); the API stays the only real validation.
 */
export const LANDING_DRAFT_LIMITS = {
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
  highlights: 4,
  highlightTitle: 60,
  highlightText: 140,
  serviceDescription: 160,
  teamRole: 60,
  teamBio: 500,
  testimonials: 6,
  testimonialQuote: 300,
  testimonialAuthor: 60,
  whatsapp: 30,
  bookLabel: 30,
  sectionTitle: 60,
  announcementText: 140,
  pages: 3,
  pageSlug: 40,
  pageTitle: 60,
  pageBody: 6000,
} as const;

export interface LandingDraft {
  enabled: boolean;
  sections: LandingSection[];
  headline: string;
  subheadline: string;
  aboutText: string;
  aboutImageUrl: string;
  gallery: Array<{ url: string; alt: string }>;
  address: string;
  mapsUrl: string;
  phone: string;
  /** Hito 24a: public WhatsApp number, international format. */
  whatsapp: string;
  email: string;
  social: Array<{ network: LandingSocialNetwork; url: string }>;
  faq: Array<{ question: string; answer: string }>;
  seoDescription: string;
  highlights: Array<{ title: string; text: string }>;
  /** By `Service.id`. Keeps entries of services the editor does not list (inactive ones) so a save never drops them. */
  serviceDescriptions: Record<string, string>;
  /** By `Resource.id`, same rule as {@link serviceDescriptions}. */
  teamProfiles: Record<string, { role: string; photoUrl: string; bio: string }>;
  testimonials: Array<{ quote: string; author: string }>;
  /** Hito 24a: main button text, `""` = the default. */
  bookLabel: string;
  /** Hito 24a: own heading per section, `""` (or absent) = the default. */
  sectionTitles: Partial<Record<LandingSectionId, string>>;
  /** Hito 24b: design choices; tones by section id (absent = `"plain"`). */
  design: Omit<LandingDesign, "sectionTones"> & { sectionTones: Partial<Record<LandingSectionId, LandingSectionTone>> };
  /** Hito 24c: notice bar; `""` = none / no end date. */
  announcementText: string;
  announcementEndsOn: string;
  heroActions: LandingHeroActions;
  pages: LandingPageEntry[];
}

export function toDraft(config: LandingConfig): LandingDraft {
  return {
    enabled: config.enabled,
    sections: config.sections.map((section) => ({ ...section })),
    headline: config.hero.headline ?? "",
    subheadline: config.hero.subheadline ?? "",
    aboutText: config.about?.text ?? "",
    aboutImageUrl: config.about?.imageUrl ?? "",
    gallery: config.gallery.map((item) => ({ ...item })),
    address: config.contact.address ?? "",
    mapsUrl: config.contact.mapsUrl ?? "",
    phone: config.contact.phone ?? "",
    whatsapp: config.contact.whatsapp ?? "",
    email: config.contact.email ?? "",
    social: config.contact.social.map((link) => ({ ...link })),
    faq: config.faq.map((item) => ({ ...item })),
    seoDescription: config.seo.description ?? "",
    highlights: config.highlights.map((item) => ({ title: item.title, text: item.text ?? "" })),
    serviceDescriptions: Object.fromEntries(config.serviceDescriptions.map((item) => [item.serviceId, item.text])),
    teamProfiles: Object.fromEntries(
      config.teamProfiles.map((item) => [item.resourceId, { role: item.role ?? "", photoUrl: item.photoUrl ?? "", bio: item.bio ?? "" }]),
    ),
    testimonials: config.testimonials.map((item) => ({ ...item })),
    bookLabel: config.wording.bookLabel ?? "",
    sectionTitles: Object.fromEntries(config.wording.sectionTitles.map((item) => [item.id, item.title])),
    design: {
      fontPair: config.design.fontPair,
      hero: config.design.hero,
      servicesLayout: config.design.servicesLayout,
      teamLayout: config.design.teamLayout,
      sectionTones: Object.fromEntries(config.design.sectionTones.map((item) => [item.id, item.tone])),
    },
    announcementText: config.announcement.text ?? "",
    announcementEndsOn: config.announcement.endsOn ?? "",
    heroActions: { ...config.heroActions },
    pages: config.pages.map((page) => ({ ...page })),
  };
}

function textOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Draft → API body. Blank optional texts become `null`; "about" without text is `null` (its image alone is
 * dropped); fully blank gallery/social/FAQ rows are dropped so an "add row" the user never filled in does not
 * fail validation. Half-filled rows are KEPT, so the API's error points at them instead of losing input.
 */
export function fromDraft(draft: LandingDraft): LandingConfig {
  const aboutText = textOrNull(draft.aboutText);
  return {
    enabled: draft.enabled,
    sections: draft.sections.map((section) => ({ ...section })),
    hero: { headline: textOrNull(draft.headline), subheadline: textOrNull(draft.subheadline) },
    about: aboutText ? { text: aboutText, imageUrl: textOrNull(draft.aboutImageUrl) } : null,
    gallery: draft.gallery
      .filter((item) => item.url.trim() || item.alt.trim())
      .map((item) => ({ url: item.url.trim(), alt: item.alt.trim() })),
    contact: {
      address: textOrNull(draft.address),
      mapsUrl: textOrNull(draft.mapsUrl),
      phone: textOrNull(draft.phone),
      whatsapp: textOrNull(draft.whatsapp),
      email: textOrNull(draft.email),
      social: draft.social.filter((link) => link.url.trim()).map((link) => ({ network: link.network, url: link.url.trim() })),
    },
    faq: draft.faq
      .filter((item) => item.question.trim() || item.answer.trim())
      .map((item) => ({ question: item.question.trim(), answer: item.answer.trim() })),
    seo: { description: textOrNull(draft.seoDescription) },
    highlights: draft.highlights
      .filter((item) => item.title.trim() || item.text.trim())
      .map((item) => ({ title: item.title.trim(), text: textOrNull(item.text) })),
    serviceDescriptions: Object.entries(draft.serviceDescriptions)
      .filter(([, text]) => text.trim())
      .map(([serviceId, text]) => ({ serviceId, text: text.trim() })),
    teamProfiles: Object.entries(draft.teamProfiles)
      .filter(([, profile]) => profile.role.trim() || profile.photoUrl.trim() || profile.bio.trim())
      .map(([resourceId, profile]) => ({ resourceId, role: textOrNull(profile.role), photoUrl: textOrNull(profile.photoUrl), bio: textOrNull(profile.bio) })),
    testimonials: draft.testimonials
      .filter((item) => item.quote.trim() || item.author.trim())
      .map((item) => ({ quote: item.quote.trim(), author: item.author.trim() })),
    wording: {
      bookLabel: textOrNull(draft.bookLabel),
      // In the page's section order, blank titles dropped (blank = keep the default heading).
      sectionTitles: draft.sections.flatMap((section) => {
        const title = draft.sectionTitles[section.id]?.trim() ?? "";
        return title ? [{ id: section.id, title }] : [];
      }),
    },
    design: {
      fontPair: draft.design.fontPair,
      hero: draft.design.hero,
      servicesLayout: draft.design.servicesLayout,
      teamLayout: draft.design.teamLayout,
      // In the page's section order; "plain" is the default, so it is not stored.
      sectionTones: draft.sections.flatMap((section) => {
        const tone = draft.design.sectionTones[section.id] ?? "plain";
        return tone === "plain" ? [] : [{ id: section.id, tone }];
      }),
    },
    announcement: { text: textOrNull(draft.announcementText), endsOn: textOrNull(draft.announcementEndsOn) },
    heroActions: { ...draft.heroActions },
    pages: draft.pages
      .filter((page) => page.title.trim() || page.body.trim() || page.slug.trim())
      .map((page) => ({ slug: page.slug.trim().replace(/^-+|-+$/g, ""), title: page.title.trim(), body: page.body.trim(), inNav: page.inNav })),
  };
}

/**
 * What the address field keeps while the user types: same characters as {@link pageSlugFromTitle} but a
 * trailing hyphen survives (the next word is on its way); {@link fromDraft} trims it.
 */
export function normalizePageSlugInput(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, LANDING_DRAFT_LIMITS.pageSlug);
}

/**
 * A page title → the address it gets (`Bonos regalo` → `bonos-regalo`): accents removed, lowercase, anything
 * else becomes a single hyphen, cut to the API's limit without a trailing hyphen.
 */
export function pageSlugFromTitle(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, LANDING_DRAFT_LIMITS.pageSlug)
    .replace(/-+$/g, "");
}

/** Moves `id` one place up (`-1`) or down (`+1`); a move past either end is a no-op. */
export function moveSection(sections: readonly LandingSection[], id: LandingSectionId, direction: -1 | 1): LandingSection[] {
  const index = sections.findIndex((section) => section.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= sections.length) {
    return [...sections];
  }
  const next = [...sections];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function isRequiredSection(id: LandingSectionId): boolean {
  return LANDING_REQUIRED_SECTION_IDS.includes(id);
}

/** `true` for an absolute `https://` URL — same rule as the API's `isHttpsUrl`, for inline field hints. */
export function looksLikeHttpsUrl(value: string): boolean {
  try {
    return new URL(value.trim()).protocol === "https:";
  } catch {
    return false;
  }
}

export const SECTION_LABELS: Record<LandingSectionId, string> = {
  services: "Servicios",
  products: "Productos",
  about: "Sobre nosotros",
  highlights: "Por qué elegirnos",
  team: "Equipo",
  gallery: "Galería",
  testimonials: "Opiniones de clientes",
  hours: "Horario",
  contact: "Ubicación y contacto",
  faq: "Preguntas frecuentes",
};

export { LANDING_SECTION_IDS };

const FIELD_LABELS: Record<string, string> = {
  "hero.headline": "Titular",
  "hero.subheadline": "Subtítulo",
  "about.text": "Texto de Sobre nosotros",
  "about.imageUrl": "Imagen de Sobre nosotros",
  "contact.address": "Dirección",
  "contact.mapsUrl": "Enlace de mapa",
  "contact.phone": "Teléfono público",
  "contact.email": "Email público",
  "contact.whatsapp": "WhatsApp (con prefijo de país, p. ej. +34)",
  "wording.bookLabel": "Texto del botón principal",
  "seo.description": "Descripción para buscadores",
  sections: "Orden de las secciones",
  "announcement.text": "Texto del aviso",
  "announcement.endsOn": "Fecha de fin del aviso",
  "heroActions.primary": "Botón principal de la cabecera (necesita el teléfono o el WhatsApp que abre)",
  "heroActions.secondary": "Segundo botón de la cabecera (distinto del principal y con su teléfono o WhatsApp)",
  pages: "Páginas propias (cada una con una dirección distinta)",
};

const LIST_LABELS: Record<string, string> = {
  "gallery.url": "Imagen {n}",
  "gallery.alt": "Descripción de la imagen {n}",
  "contact.social.url": "Enlace de la red {n}",
  "faq.question": "Pregunta {n}",
  "faq.answer": "Respuesta {n}",
  "highlights.title": "Punto fuerte {n}",
  "highlights.text": "Detalle del punto fuerte {n}",
  "testimonials.quote": "Opinión {n}",
  "testimonials.author": "Autor de la opinión {n}",
  "serviceDescriptions.text": "Descripción de un servicio",
  "teamProfiles.role": "Cargo de una persona del equipo",
  "teamProfiles.photoUrl": "Foto de una persona del equipo",
  "teamProfiles.bio": "Presentación de una persona del equipo",
  "wording.sectionTitles.title": "Título de la sección {n}",
  "pages.slug": "Dirección de la página {n} (minúsculas, números y guiones)",
  "pages.title": "Título de la página {n}",
  "pages.body": "Texto de la página {n}",
};

/**
 * Turns the API's `400 VALIDATION_ERROR` message (`"<path>: <issue>; <path>: <issue>"`, see
 * `apps/api/src/middleware/validate.ts`) into a Spanish sentence naming the editor's own field labels.
 * Unknown paths fall back to a generic sentence; the English issue text is never shown.
 */
export function describeLandingSaveError(message: string): string {
  const labels = new Set<string>();
  const body = message.replace(/^Invalid request body:\s*/, "");
  for (const part of body.split(";")) {
    const path = part.split(":")[0]?.trim() ?? "";
    const list = path.match(/^(gallery|faq|contact\.social|highlights|testimonials|serviceDescriptions|teamProfiles|wording\.sectionTitles|pages)\.(\d+)\.(\w+)$/);
    if (list) {
      const template = LIST_LABELS[`${list[1]}.${list[3]}`];
      if (template) labels.add(template.replace("{n}", String(Number(list[2]) + 1)));
      continue;
    }
    const label = FIELD_LABELS[path];
    if (label) labels.add(label);
  }
  if (labels.size === 0) {
    return "No se han podido guardar los cambios. Revisa los campos e inténtalo de nuevo.";
  }
  return `No se ha guardado. Revisa: ${[...labels].join(", ")}. Los enlaces tienen que empezar por https:// y los campos de cada fila no pueden quedar a medias.`;
}
