import Link from "next/link";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { FOCUS_OUTLINE } from "@/components/public/styles";
import { copy, type PortalCopyKey } from "@/lib/public-copy";
import { bookingHref } from "@/lib/landing";
import { privacyHref } from "@/lib/privacy-policy";
import type { LandingSectionId, PublicTenantDto } from "@/types/public";
import { LandingImage } from "./landing-image";
import { BOOK_LINK_CLASS, sectionAnchor } from "./landing-sections";
import { LANDING_CONTAINER, type LandingMoodLayout } from "./mood-layout";

/**
 * The frame shared by the landing (`/{slug}`) and its detail pages (`/{slug}/servicios/{id}`,
 * `/{slug}/equipo/{id}`, Hito 23b): top navigation, footer and the fixed mobile "book" bar.
 */

/** The sections worth a link in the top navigation, when they are on the page. */
const NAV_SECTIONS: Array<{ id: LandingSectionId; label: PortalCopyKey }> = [
  { id: "services", label: "landing.services.title" },
  { id: "products", label: "landing.products.title" },
  { id: "about", label: "landing.about.title" },
  { id: "team", label: "landing.team.title" },
  { id: "hours", label: "landing.hours.title" },
  { id: "contact", label: "landing.nav.contact" },
];

/**
 * @param onHome `true` on the landing itself: section links are in-page anchors (`#seccion-x`). On a
 *   detail page they point back to the landing (`/{slug}#seccion-x`).
 */
export function LandingNav({
  tenant,
  sections,
  layout,
  sticky,
  onHome = false,
}: {
  tenant: PublicTenantDto;
  sections: LandingSectionId[];
  layout: LandingMoodLayout;
  sticky: boolean;
  onHome?: boolean;
}) {
  const links = NAV_SECTIONS.filter((item) => sections.includes(item.id));
  const home = `/${encodeURIComponent(tenant.slug)}`;
  return (
    <header className={cn(sticky && "sticky top-0 z-20", layout.nav)}>
      <div className={cn(LANDING_CONTAINER, "flex h-16 items-center gap-6")}>
        <Link href={home} className={cn("mr-auto flex min-w-0 items-center gap-3", FOCUS_OUTLINE)}>
          {tenant.logoUrl ? (
            <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-white p-0.5">
              <LandingImage src={tenant.logoUrl} alt="" eager className="h-full w-full object-contain" />
            </span>
          ) : null}
          <span className={cn("truncate", layout.navName)}>{tenant.name}</span>
        </Link>
        <nav aria-label={copy("landing.nav.label")} className="hidden md:block">
          <ul className="flex items-center gap-6">
            {links.map((item) => (
              <li key={item.id}>
                <a
                  href={`${onHome ? "" : home}#${sectionAnchor(item.id)}`}
                  className={cn("text-sm text-ink-muted hover:text-ink", FOCUS_OUTLINE)}
                >
                  {copy(item.label)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <Link href={bookingHref(tenant.slug)} className={cn(buttonVariants({ size: "sm" }), "hidden h-9 px-4 font-semibold sm:inline-flex")}>
          {copy("landing.cta.book")}
        </Link>
      </div>
    </header>
  );
}

export function LandingFooter({ tenant, layout }: { tenant: PublicTenantDto; layout: LandingMoodLayout }) {
  return (
    <footer className="py-8">
      <div
        className={cn(
          LANDING_CONTAINER,
          "flex flex-wrap items-center gap-2 text-sm text-ink-muted",
          layout.hero === "masthead" ? "flex-col justify-center text-center" : "justify-between",
        )}
      >
        <p>{copy("landing.footer.copyright", { tenantName: tenant.name })}</p>
        <Link href={privacyHref(tenant.slug)} className={cn("underline underline-offset-2 hover:text-ink", FOCUS_OUTLINE)}>
          {copy("landing.footer.privacy")}
        </Link>
      </div>
    </footer>
  );
}

/** Mobile: the booking button stays at thumb reach while scrolling (from 640px the navigation has it). */
export function MobileBookBar({ href, label = copy("landing.cta.book") }: { href: string; label?: string }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 p-3 backdrop-blur sm:hidden">
      <Link href={href} className={cn(BOOK_LINK_CLASS, "w-full")}>
        {label}
      </Link>
    </div>
  );
}
