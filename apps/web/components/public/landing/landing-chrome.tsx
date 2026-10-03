import { closureNotice } from "@/lib/closures";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { FOCUS_OUTLINE } from "@/components/public/styles";
import { copy } from "@/lib/public-copy";
import { bookingHref, telHref, whatsappHref } from "@/lib/landing";
import { activeAnnouncement, ownPageHref } from "@/lib/landing-extras";
import { bookLabel, navLabel } from "@/lib/landing-wording";
import { legalNoticeHref } from "@/lib/legal-notice";
import { privacyHref } from "@/lib/privacy-policy";
import type { LandingConfig, LandingSectionId, PublicTenantDto } from "@/types/public";
import { LandingImage } from "./landing-image";
import { BOOK_LINK_CLASS, sectionAnchor, SOCIAL_COPY } from "./landing-sections";
import { LANDING_CONTAINER, type LandingMoodLayout } from "./mood-layout";

/**
 * The frame shared by the landing (`/{slug}`) and its detail pages (`/{slug}/servicios/{id}`,
 * `/{slug}/equipo/{id}`, Hito 23b): top navigation, footer and the fixed mobile "book" bar.
 * Hito 24a: labels follow the tenant's own wording (`lib/landing-wording.ts`), the footer carries the
 * business's contact, networks and legal links, and WhatsApp joins the mobile bar.
 */

/** The sections worth a link in the top navigation, when they are on the page. */
const NAV_SECTIONS: LandingSectionId[] = ["services", "products", "about", "team", "hours", "contact"];

/**
 * @param onHome `true` on the landing itself: section links are in-page anchors (`#seccion-x`). On a
 *   detail page they point back to the landing (`/{slug}#seccion-x`).
 */
export function LandingNav({
  tenant,
  landing,
  sections,
  layout,
  sticky,
  onHome = false,
}: {
  tenant: PublicTenantDto;
  landing: LandingConfig;
  sections: LandingSectionId[];
  layout: LandingMoodLayout;
  sticky: boolean;
  onHome?: boolean;
}) {
  const links = NAV_SECTIONS.filter((id) => sections.includes(id));
  const navPages = landing.pages.filter((page) => page.inNav);
  const home = `/${encodeURIComponent(tenant.slug)}`;
  // Hito 24c: with own pages the menu can reach 9 links. The more links, the wider the screen it waits for;
  // it wraps instead of pushing the page sideways if the names are long.
  const count = links.length + navPages.length;
  const navFrom = count > 6 ? "xl:block" : count > 5 ? "lg:block" : "md:block";
  return (
    <header className={cn(sticky && "sticky top-0 z-20", layout.nav)}>
      <div className={cn(LANDING_CONTAINER, "flex min-h-16 items-center gap-6 py-2")}>
        <Link href={home} className={cn("mr-auto flex min-w-0 items-center gap-3", FOCUS_OUTLINE)}>
          {tenant.logoUrl ? (
            <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-white p-0.5">
              <LandingImage src={tenant.logoUrl} alt="" eager className="h-full w-full object-contain" />
            </span>
          ) : null}
          <span className={cn("truncate", layout.navName)}>{tenant.name}</span>
        </Link>
        <nav aria-label={copy("landing.nav.label")} className={cn("hidden min-w-0", navFrom)}>
          <ul className="flex flex-wrap items-center justify-end gap-x-6 gap-y-1">
            {links.map((id) => (
              <li key={id}>
                <a href={`${onHome ? "" : home}#${sectionAnchor(id)}`} className={cn("text-sm text-ink-muted hover:text-ink", FOCUS_OUTLINE)}>
                  {navLabel(landing, id)}
                </a>
              </li>
            ))}
            {navPages.map((page) => (
              <li key={page.slug}>
                <Link href={ownPageHref(tenant.slug, page.slug)} className={cn("text-sm text-ink-muted hover:text-ink", FOCUS_OUTLINE)}>
                  {page.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <Link href={bookingHref(tenant.slug)} className={cn(buttonVariants({ size: "sm" }), "hidden h-9 px-4 font-semibold sm:inline-flex")}>
          {bookLabel(landing)}
        </Link>
      </div>
    </header>
  );
}

/**
 * Footer of the landing and its pages: who the business is and where (name, address), how to reach it (phone,
 * WhatsApp, email), its networks, and the legal links every business website needs (privacy, legal notice).
 * Each block only renders when the tenant published its data.
 */
export function LandingFooter({ tenant, landing, layout }: { tenant: PublicTenantDto; landing: LandingConfig; layout: LandingMoodLayout }) {
  const { address, mapsUrl, phone, whatsapp, email, social } = landing.contact;
  const centered = layout.align === "center";
  const linkClass = cn("text-ink underline underline-offset-4", FOCUS_OUTLINE);
  const hasContact = Boolean(phone || whatsapp || email);

  return (
    <footer className="mt-8 border-t border-border">
      <div className={cn(LANDING_CONTAINER, "py-10")}>
        <div
          className={cn(
            "text-sm",
            // Centred Moods: the blocks that exist stay centred as a group (an empty column would push them aside).
            centered ? "flex flex-wrap justify-center gap-x-20 gap-y-8 text-center" : "grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr]",
          )}
        >
          <div className="min-w-0">
            <p className="mood-heading text-lg text-ink">{tenant.name}</p>
            {address ? (
              <p className="mt-2 whitespace-pre-line text-ink-muted">
                {mapsUrl ? (
                  <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className={cn(linkClass, "text-ink-muted hover:text-ink")}>
                    {address}
                  </a>
                ) : (
                  address
                )}
              </p>
            ) : null}
          </div>
          {hasContact ? (
            <div className="min-w-0">
              <p className="font-semibold text-ink">{copy("landing.footer.contact")}</p>
              <ul className="mt-2 space-y-1.5">
                {phone ? (
                  <li>
                    <a href={telHref(phone)} className={linkClass}>
                      {phone}
                    </a>
                  </li>
                ) : null}
                {whatsapp ? (
                  <li>
                    <a href={whatsappHref(whatsapp)} target="_blank" rel="noopener noreferrer" className={linkClass}>
                      {copy("landing.contact.whatsappAction")}
                    </a>
                  </li>
                ) : null}
                {email ? (
                  <li className="break-words">
                    <a href={`mailto:${email}`} className={linkClass}>
                      {email}
                    </a>
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}
          {social.length > 0 ? (
            <div className="min-w-0">
              <p className="font-semibold text-ink">{copy("landing.footer.follow")}</p>
              <ul className={cn("mt-2 flex flex-wrap gap-x-4 gap-y-1.5", centered && "justify-center")}>
                {social.map((link, index) => (
                  <li key={index}>
                    <a href={link.url} target="_blank" rel="noopener noreferrer" className={linkClass}>
                      {copy(SOCIAL_COPY[link.network])}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        <div
          className={cn(
            "mt-10 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-6 text-sm text-ink-muted",
            centered ? "justify-center" : "justify-between",
          )}
        >
          <p>{copy("landing.footer.copyright", { tenantName: tenant.name })}</p>
          <ul className={cn("flex flex-wrap gap-x-5 gap-y-2", centered && "justify-center")}>
            {landing.pages.map((page) => (
              <li key={page.slug}>
                <Link href={ownPageHref(tenant.slug, page.slug)} className={cn("underline underline-offset-2 hover:text-ink", FOCUS_OUTLINE)}>
                  {page.title}
                </Link>
              </li>
            ))}
            <li>
              <Link href={privacyHref(tenant.slug)} className={cn("underline underline-offset-2 hover:text-ink", FOCUS_OUTLINE)}>
                {copy("landing.footer.privacy")}
              </Link>
            </li>
            <li>
              <Link href={legalNoticeHref(tenant.slug)} className={cn("underline underline-offset-2 hover:text-ink", FOCUS_OUTLINE)}>
                {copy("landing.footer.legal")}
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}

/**
 * Hito 24c: the business's one-line notice, above the navigation (it scrolls away; the navigation stays).
 * Rendered only while active (`lib/landing-extras.ts#activeAnnouncement`, the business's own clock).
 */
export function AnnouncementBar({ tenant, landing, now }: { tenant: PublicTenantDto; landing: LandingConfig; now?: Date }) {
  // The business's own notice wins; otherwise the next closure announces itself (Hito 25a, D7).
  const text = activeAnnouncement(landing, tenant.timezone, now) ?? closureNotice(tenant.closures, tenant.timezone, now);
  if (!text) {
    return null;
  }
  return (
    <aside aria-label={copy("landing.announcement.label")} className="bg-[var(--brand-primary)] text-[var(--brand-on-primary)]">
      <p className={cn(LANDING_CONTAINER, "py-2.5 text-center text-sm leading-snug font-medium")}>{text}</p>
    </aside>
  );
}

/**
 * Mobile: the booking button stays at thumb reach while scrolling (from 640px the navigation has it). With a
 * public WhatsApp number, a second button opens the chat next to it.
 */
export function MobileBookBar({
  href,
  label,
  whatsapp = null,
  tenantName,
}: {
  href: string;
  label: string;
  whatsapp?: string | null;
  tenantName: string;
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-border bg-surface/95 p-3 backdrop-blur sm:hidden">
      <Link href={href} className={cn(BOOK_LINK_CLASS, "flex-1")}>
        {label}
      </Link>
      {whatsapp ? (
        <a
          href={whatsappHref(whatsapp)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={copy("landing.cta.whatsapp.aria", { tenantName })}
          className={cn(buttonVariants({ size: "lg", variant: "outline" }), "h-12 border-border-strong bg-transparent px-4 text-base font-semibold text-ink")}
        >
          {copy("landing.cta.whatsapp")}
        </a>
      ) : null}
    </div>
  );
}
