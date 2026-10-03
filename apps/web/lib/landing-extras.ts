import { bookingHref, productHref, serviceHref, teamMemberHref, telHref, whatsappHref } from "@/lib/landing";
import { bookLabel } from "@/lib/landing-wording";
import { copy } from "@/lib/public-copy";
import { getAccessibleBrandColors } from "@/lib/contrast";
import { getZonedParts, isValidTimeZone } from "@/lib/zoned-time";
import type { LandingConfig, LandingHeroSecondaryAction, LandingPageEntry, PublicTenantDto } from "@/types/public";

/**
 * Hito 24c: the notice bar, the hero's buttons, the business's own pages, the generated share image and the
 * per-business sitemap. Pure and unit-tested (`lib/landing-extras.test.ts`); the components only render.
 */

/** Today in the business's timezone as `YYYY-MM-DD`, `null` for an unknown zone. */
export function tenantToday(timeZone: string, now: Date = new Date()): string | null {
  if (!isValidTimeZone(timeZone)) {
    return null;
  }
  const { year, month, day } = getZonedParts(now, timeZone);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * The notice to show now, or `null`. It is shown up to and including `endsOn` in the business's timezone, so
 * "until 31 August" means the whole of that day where the business is. With an unknown zone and an end date
 * it is hidden: an expired notice on the page is worse than a missing one.
 */
export function activeAnnouncement(landing: Pick<LandingConfig, "announcement">, timeZone: string, now: Date = new Date()): string | null {
  const { text, endsOn } = landing.announcement;
  if (!text) {
    return null;
  }
  if (!endsOn) {
    return text;
  }
  const today = tenantToday(timeZone, now);
  return today !== null && today <= endsOn ? text : null;
}

export type HeroActionKind = "book" | "services" | "whatsapp" | "call";

export interface HeroAction {
  kind: HeroActionKind;
  href: string;
  label: string;
  /** Opens outside the site (WhatsApp): new tab. */
  external: boolean;
  ariaLabel: string | null;
}

function heroAction(
  kind: Exclude<LandingHeroSecondaryAction, "none">,
  slug: string,
  landing: Pick<LandingConfig, "contact" | "wording">,
  tenantName: string,
  servicesAnchor: string,
): HeroAction | null {
  switch (kind) {
    case "book":
      return { kind, href: bookingHref(slug), label: bookLabel(landing), external: false, ariaLabel: null };
    case "services":
      return { kind, href: `#${servicesAnchor}`, label: copy("landing.cta.seeServices"), external: false, ariaLabel: null };
    case "whatsapp":
      return landing.contact.whatsapp
        ? {
            kind,
            href: whatsappHref(landing.contact.whatsapp),
            label: copy("landing.contact.whatsappAction"),
            external: true,
            // The visible text already says what it does (and must stay inside the accessible name).
            ariaLabel: null,
          }
        : null;
    case "call":
      return landing.contact.phone
        ? { kind, href: telHref(landing.contact.phone), label: copy("landing.cta.call"), external: false, ariaLabel: copy("landing.cta.call.aria", { tenantName }) }
        : null;
  }
}

/**
 * The hero's two buttons. The API refuses a contact button without its number, but a stored landing is read
 * defensively: a main button that cannot work falls back to booking, a second one that cannot work (or would
 * repeat the first) is dropped.
 */
export function resolveHeroActions(
  slug: string,
  landing: Pick<LandingConfig, "contact" | "wording" | "heroActions">,
  tenantName: string,
  servicesAnchor: string,
): { primary: HeroAction; secondary: HeroAction | null } {
  const primary =
    heroAction(landing.heroActions.primary, slug, landing, tenantName, servicesAnchor) ?? heroAction("book", slug, landing, tenantName, servicesAnchor);
  const wanted = landing.heroActions.secondary;
  const secondary = wanted === "none" ? null : heroAction(wanted, slug, landing, tenantName, servicesAnchor);
  return {
    // `heroAction("book", ...)` never returns null.
    primary: primary as HeroAction,
    secondary: secondary && secondary.kind !== primary?.kind ? secondary : null,
  };
}

/** `/{slug}/p/{page}`. */
export function ownPageHref(slug: string, pageSlug: string): string {
  return `/${encodeURIComponent(slug)}/p/${encodeURIComponent(pageSlug)}`;
}

export function findOwnPage(landing: Pick<LandingConfig, "pages">, pageSlug: string): LandingPageEntry | null {
  return landing.pages.find((page) => page.slug === pageSlug) ?? null;
}

export type PageBlock = { kind: "heading"; text: string } | { kind: "paragraph"; text: string } | { kind: "list"; items: string[] };

/**
 * A page body (plain text) → blocks. Blank lines split blocks; `## ` starts a subheading and `- ` a list item;
 * any other line joins the paragraph it is in (single line breaks are kept when rendering). No HTML or links
 * are interpreted: the text is rendered escaped, so a page can never inject markup.
 */
export function parsePageBody(body: string): PageBlock[] {
  const blocks: PageBlock[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length > 0) {
      blocks.push({ kind: "paragraph", text: paragraph.join("\n") });
      paragraph = [];
    }
  };
  for (const raw of body.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    // `line` is trimmed, so a marker with nothing after it is just "##" or "-".
    if (line === "##" || line.startsWith("## ")) {
      flush();
      const text = line.slice(2).trim();
      if (text) {
        blocks.push({ kind: "heading", text });
      }
      continue;
    }
    if (line === "-" || line.startsWith("- ")) {
      flush();
      const item = line.slice(1).trim();
      const last = blocks[blocks.length - 1];
      if (!item) {
        continue;
      }
      if (last?.kind === "list") {
        last.items.push(item);
      } else {
        blocks.push({ kind: "list", items: [item] });
      }
      continue;
    }
    paragraph.push(line);
  }
  flush();
  return blocks;
}

/** First paragraph of a page, cut to a meta description's length. */
export function pageSummary(body: string, max = 160): string | null {
  const first = parsePageBody(body).find((block) => block.kind === "paragraph");
  if (!first || first.kind !== "paragraph") {
    return null;
  }
  const text = first.text.replace(/\s+/g, " ");
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/** `/{slug}/imagen-compartir`: the generated share image (brand colour, name, headline). */
export function shareImageHref(slug: string): string {
  return `/${encodeURIComponent(slug)}/imagen-compartir`;
}

export interface ShareImageContent {
  name: string;
  /** The headline, else the search description, else nothing. */
  line: string | null;
  /** First line of the address, if published. */
  place: string | null;
  background: string;
  foreground: string;
}

/**
 * What the generated share image says and in which colours: the brand colour (contrast-corrected, same rule as
 * the site) with its readable text colour. Built only from the public DTO; no remote image is fetched.
 */
export function shareImageContent(tenant: Pick<PublicTenantDto, "name" | "primaryColor">, landing: Pick<LandingConfig, "hero" | "seo" | "contact">): ShareImageContent {
  const colors = getAccessibleBrandColors(tenant.primaryColor);
  return {
    name: tenant.name,
    line: landing.hero.headline ?? landing.seo.description ?? null,
    place: landing.contact.address?.split("\n")[0]?.trim() || null,
    background: colors.brandPrimary,
    foreground: colors.brandOnPrimary,
  };
}

/** `/{slug}/sitemap.xml`. */
export function sitemapHref(slug: string): string {
  return `/${encodeURIComponent(slug)}/sitemap.xml`;
}

/** Every public path of a published landing worth listing for search engines (legal pages are `noindex`). */
export function sitemapPaths(
  slug: string,
  landing: Pick<LandingConfig, "pages">,
  ids: { serviceIds: readonly string[]; resourceIds: readonly string[]; productIds: readonly string[] },
): string[] {
  return [
    `/${encodeURIComponent(slug)}`,
    `/${encodeURIComponent(slug)}/reservar`,
    ...landing.pages.map((page) => ownPageHref(slug, page.slug)),
    ...ids.serviceIds.map((id) => serviceHref(slug, id)),
    ...ids.resourceIds.map((id) => teamMemberHref(slug, id)),
    ...ids.productIds.map((id) => productHref(slug, id)),
  ];
}

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

/** A `<urlset>` for absolute URLs. */
export function buildSitemapXml(urls: readonly string[]): string {
  const entries = urls.map((url) => `  <url><loc>${escapeXml(url)}</loc></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}
