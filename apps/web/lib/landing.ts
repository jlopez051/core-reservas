import { WEEKDAYS, type LandingConfig, type LandingSectionId, type BusinessClosure, type PublicBusinessHours, type PublicProductDto, type PublicResourceDto, type PublicServiceDto, type PublicTenantDto, type Weekday } from "@/types/public";
import { getZonedParts, isValidTimeZone } from "@/lib/zoned-time";
import { addDays, closureOn } from "@/lib/closures";

/**
 * Pure helpers for the per-tenant landing page (Hito 20d, `docs/hitos/20d_landing_negocio_spec.md`).
 * No words here (those live in `lib/public-copy.ts`) and no React: everything is unit-tested in
 * `lib/landing.test.ts`.
 */

/**
 * URL of the booking funnel, optionally with a service preselected (`?servicio=`), which
 * `components/public/booking-funnel.tsx` turns into "step 2 with that service".
 */
export function bookingHref(slug: string, serviceId?: string): string {
  const base = `/${encodeURIComponent(slug)}/reservar`;
  return serviceId ? `${base}?servicio=${encodeURIComponent(serviceId)}` : base;
}

/** What the landing has to render with, besides the landing config itself. */
export interface LandingData {
  /** `null` = the request failed: the services section still renders, with a "see them when booking" note. */
  services: PublicServiceDto[] | null;
  resources: Pick<PublicResourceDto, "id" | "name">[] | null;
  /** Hito 23b. `null` = the request failed (or the editor preview has none): the section is skipped. */
  products: PublicProductDto[] | null;
  /** Hito 25b: the full public resources (hours, services), for the hero's next free slot. Absent in the editor preview. */
  bookableResources?: PublicResourceDto[] | null;
}

/**
 * The middle sections to render, in the tenant's order: visible AND with something to show. An empty
 * optional section (no "about" text, no photos, no FAQ, no contact data, no team) is skipped instead of
 * rendering an empty heading. `services` and `hours` always render (required, see `@core-reservas/types`).
 */
export function getRenderableSections(landing: LandingConfig, data: LandingData): LandingSectionId[] {
  return landing.sections
    .filter((section) => section.visible && hasContent(section.id, landing, data))
    .map((section) => section.id);
}

function hasContent(id: LandingSectionId, landing: LandingConfig, data: LandingData): boolean {
  switch (id) {
    case "services":
    case "hours":
      return true;
    case "about":
      return landing.about !== null;
    case "team":
      return data.resources !== null && data.resources.length > 0;
    case "products":
      return data.products !== null && data.products.length > 0;
    case "gallery":
      return landing.gallery.length > 0;
    case "contact": {
      const { address, mapsUrl, phone, whatsapp, email, social } = landing.contact;
      return Boolean(address || mapsUrl || phone || whatsapp || email) || social.length > 0;
    }
    case "faq":
      return landing.faq.length > 0;
    case "highlights":
      return landing.highlights.length > 0;
    case "testimonials":
      return landing.testimonials.length > 0;
  }
}

export interface WeeklyHoursRow {
  weekday: Weekday;
  /** `null` = closed that day (absent from `businessHours` or explicitly `null`). */
  window: { open: string; close: string } | null;
}

/** Monday-first rows for the hours table. A day absent from `businessHours` is closed (same rule as the slot grid). */
export function getWeeklyHours(businessHours: PublicBusinessHours): WeeklyHoursRow[] {
  return WEEKDAYS.map((weekday) => {
    const window = businessHours[weekday];
    return { weekday, window: window ? { open: window.open, close: window.close } : null };
  });
}

/** Today's weekday on the TENANT's clock, or `null` for an unknown zone (the table then highlights nothing). */
export function getTenantWeekday(timeZone: string, now: Date = new Date()): Weekday | null {
  if (!isValidTimeZone(timeZone)) {
    return null;
  }
  const weekday = getZonedParts(now, timeZone).weekday;
  return (WEEKDAYS as readonly string[]).includes(weekday) ? (weekday as Weekday) : null;
}

/** "HH:MM" → minutes since midnight, `null` when malformed (stored hours are validated, this is a guard). */
function toMinutes(time: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/**
 * Live open/closed state for the hero ("Abierto ahora · cierra a las 19:00"), on the TENANT's clock.
 * - `open`: inside today's window; `closesAt` is today's closing time.
 * - `closed`: `opensAt` is the next opening within 7 days (`day` is `today`, `tomorrow` or a weekday), or
 *   `null` when the business has no hours at all (or is closed for the whole week, Hito 25a).
 * Days inside one of `closures` (Hito 25a) are closed.
 * `null` for an unknown time zone: the hero then shows no status rather than a wrong one.
 */
export type OpenStatus =
  | { state: "open"; closesAt: string }
  | { state: "closed"; opensAt: { day: "today" | "tomorrow" | Weekday; time: string } | null };

export function getOpenStatus(
  businessHours: PublicBusinessHours,
  timeZone: string,
  now: Date = new Date(),
  closures: readonly BusinessClosure[] = [],
): OpenStatus | null {
  if (!isValidTimeZone(timeZone)) {
    return null;
  }
  const parts = getZonedParts(now, timeZone);
  const todayIndex = (WEEKDAYS as readonly string[]).indexOf(parts.weekday);
  if (todayIndex < 0) {
    return null;
  }
  // Hito 25a: a day inside one of the business's closures counts as closed, whatever its weekly hours say.
  const todayDate = `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
  const closedOn = (offset: number) => closureOn(closures, addDays(todayDate, offset)) !== null;
  const today = closedOn(0) ? null : businessHours[WEEKDAYS[todayIndex]];
  if (today) {
    const open = toMinutes(today.open);
    const close = toMinutes(today.close);
    if (open !== null && close !== null && parts.minuteOfDay >= open && parts.minuteOfDay < close) {
      return { state: "open", closesAt: today.close };
    }
    if (open !== null && parts.minuteOfDay < open) {
      return { state: "closed", opensAt: { day: "today", time: today.open } };
    }
  }
  for (let offset = 1; offset <= 7; offset += 1) {
    const weekday = WEEKDAYS[(todayIndex + offset) % 7];
    const window = businessHours[weekday];
    if (window && !closedOn(offset)) {
      return { state: "closed", opensAt: { day: offset === 1 ? "tomorrow" : weekday, time: window.open } };
    }
  }
  return { state: "closed", opensAt: null };
}

/** Up to three photos of the business for the collage hero (Hito 24b): the cover first, then the gallery. */
export function collageImages(tenant: Pick<PublicTenantDto, "coverImageUrl">, landing: Pick<LandingConfig, "gallery">): string[] {
  return [tenant.coverImageUrl, ...landing.gallery.map((image) => image.url)].filter((url): url is string => Boolean(url)).slice(0, 3);
}

/** Lookup of the tenant-written extras by entity id (descriptions per service, role/photo per resource). */
export function indexServiceDescriptions(landing: LandingConfig): Map<string, string> {
  return new Map(landing.serviceDescriptions.map((item) => [item.serviceId, item.text]));
}

export function indexTeamProfiles(landing: LandingConfig): Map<string, LandingConfig["teamProfiles"][number]> {
  return new Map(landing.teamProfiles.map((item) => [item.resourceId, item]));
}

/** `tel:` href for a free-text public phone: digits and a leading `+` only. */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

/**
 * `https://wa.me/<digits>` chat link for the landing's public WhatsApp number (Hito 24a). The API only stores
 * international numbers (`+` and country code), so the digits are the full number `wa.me` expects.
 */
export function whatsappHref(number: string): string {
  return `https://wa.me/${number.replace(/\D/g, "")}`;
}

/** The tenant's own title for a section (Hito 24a), or `null` to keep the default wording. */
export function customSectionTitle(landing: Pick<LandingConfig, "wording">, id: LandingSectionId): string | null {
  return landing.wording.sectionTitles.find((item) => item.id === id)?.title ?? null;
}

/** Public page of one service (Hito 23b), linked from the landing's service list. */
export function serviceHref(slug: string, serviceId: string): string {
  return `/${encodeURIComponent(slug)}/servicios/${encodeURIComponent(serviceId)}`;
}

/** Public page of one product (Hito 23b), linked from the landing's products section. */
export function productHref(slug: string, productId: string): string {
  return `/${encodeURIComponent(slug)}/productos/${encodeURIComponent(productId)}`;
}

/** The service's own description (`Service.description`, Hito 23a) wins; else the one written in the landing
 * editor before that field existed (Hito 21d). */
export function serviceDescriptionOf(service: Pick<PublicServiceDto, "id" | "description">, landingDescriptions: Map<string, string>): string | null {
  return service.description ?? landingDescriptions.get(service.id) ?? null;
}

/** Public page of one member of the team (Hito 23b), linked from the landing's team section. */
export function teamMemberHref(slug: string, resourceId: string): string {
  return `/${encodeURIComponent(slug)}/equipo/${encodeURIComponent(resourceId)}`;
}

/** Resources that offer `serviceId`. A resource with `serviceIds: null` offers every service (Hito 21c). */
export function providersOf<R extends Pick<PublicResourceDto, "serviceIds">>(serviceId: string, resources: readonly R[]): R[] {
  return resources.filter((resource) => resource.serviceIds === null || resource.serviceIds.includes(serviceId));
}

/** Services `resource` offers, in the catalogue's order (same `null` = every service rule). */
export function servicesOf(resource: Pick<PublicResourceDto, "serviceIds">, services: readonly PublicServiceDto[]): PublicServiceDto[] {
  const offered = resource.serviceIds;
  return offered === null ? [...services] : services.filter((service) => offered.includes(service.id));
}

const SCHEMA_DAY: Record<Weekday, string> = {
  mon: "https://schema.org/Monday",
  tue: "https://schema.org/Tuesday",
  wed: "https://schema.org/Wednesday",
  thu: "https://schema.org/Thursday",
  fri: "https://schema.org/Friday",
  sat: "https://schema.org/Saturday",
  sun: "https://schema.org/Sunday",
};

/**
 * schema.org `LocalBusiness` JSON-LD for the landing (search engines' rich results). Only data the
 * tenant PUBLISHED on its landing or that the public DTO already exposes — never `whatsappNumber`.
 * Returned as a string safe to inline in `<script type="application/ld+json">`: `<` is escaped so a
 * tenant-written `</script>` can never close the tag.
 */
export function buildLocalBusinessJsonLd(tenant: PublicTenantDto, landing: LandingConfig): string {
  const image = tenant.coverImageUrl ?? tenant.logoUrl;
  const openingHours = getWeeklyHours(tenant.businessHours)
    .filter((row) => row.window !== null)
    .map((row) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: SCHEMA_DAY[row.weekday],
      opens: row.window?.open,
      closes: row.window?.close,
    }));

  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: tenant.name,
    ...(landing.seo.description ? { description: landing.seo.description } : {}),
    ...(image ? { image } : {}),
    ...(landing.contact.phone ? { telephone: landing.contact.phone } : {}),
    ...(landing.contact.email ? { email: landing.contact.email } : {}),
    ...(landing.contact.address ? { address: landing.contact.address } : {}),
    ...(landing.contact.social.length > 0 ? { sameAs: landing.contact.social.map((link) => link.url) } : {}),
    ...(openingHours.length > 0 ? { openingHoursSpecification: openingHours } : {}),
  };

  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** What a detail page (Hito 23b) describes, for {@link buildDetailJsonLd}. */
export type DetailJsonLdSubject =
  | { kind: "service"; name: string; description: string | null; imageUrl: string | null }
  | { kind: "product"; name: string; description: string | null; imageUrl: string | null }
  | { kind: "person"; name: string; role: string | null; bio: string | null; imageUrl: string | null };

/**
 * schema.org JSON-LD of a detail page (Hito 24a): the `Service`, `Product` or `Person` it shows, tied to the
 * business, plus a `BreadcrumbList` (business > page) when the absolute URLs are known (`pageUrl`/`homeUrl`
 * from `lib/site-url.ts`). Only published data; no price offer, because the public DTO carries no currency.
 * Same escaping as {@link buildLocalBusinessJsonLd}.
 */
export function buildDetailJsonLd(
  tenant: Pick<PublicTenantDto, "name">,
  subject: DetailJsonLdSubject,
  urls: { homeUrl: string; pageUrl: string } | null,
): string {
  const business = { "@type": "LocalBusiness", name: tenant.name, ...(urls ? { url: urls.homeUrl } : {}) };
  const image = subject.imageUrl ? { image: subject.imageUrl } : {};
  const main: Record<string, unknown> =
    subject.kind === "person"
      ? {
          "@context": "https://schema.org",
          "@type": "Person",
          name: subject.name,
          ...(subject.role ? { jobTitle: subject.role } : {}),
          ...(subject.bio ? { description: subject.bio } : {}),
          ...image,
          worksFor: business,
        }
      : {
          "@context": "https://schema.org",
          "@type": subject.kind === "service" ? "Service" : "Product",
          name: subject.name,
          ...(subject.description ? { description: subject.description } : {}),
          ...image,
          ...(subject.kind === "service" ? { provider: business } : { brand: { "@type": "Brand", name: tenant.name } }),
        };

  const graph: Array<Record<string, unknown>> = [main];
  if (urls) {
    graph.push({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: tenant.name, item: urls.homeUrl },
        { "@type": "ListItem", position: 2, name: subject.name, item: urls.pageUrl },
      ],
    });
  }
  return JSON.stringify(graph).replace(/</g, "\\u003c");
}
