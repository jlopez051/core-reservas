import Link from "next/link";
import { cn } from "@/lib/utils";
import { FOCUS_OUTLINE, PAGE_CONTAINER } from "@/components/public/styles";
import { copy } from "@/lib/public-copy";
import { privacyHref } from "@/lib/privacy-policy";
import { bookingHref, buildLocalBusinessJsonLd, getRenderableSections, getTenantWeekday, type LandingData } from "@/lib/landing";
import type { LandingConfig, LandingSectionId, PublicTenantDto } from "@/types/public";
import { LandingImage } from "./landing-image";
import {
  AboutSection,
  BOOK_LINK_CLASS,
  ContactSection,
  FaqSection,
  GallerySection,
  HoursSection,
  ServicesSection,
  TeamSection,
} from "./landing-sections";
import { LANDING_MOOD_LAYOUTS, type LandingMoodLayout } from "./mood-layout";

/**
 * Per-tenant landing page (Hito 20d, `docs/hitos/20d_landing_negocio_spec.md`), rendered at `/{slug}` when
 * the tenant has PUBLISHED one (`tenant.landing !== null`). Fixed hero first and footer last; the middle
 * sections follow the tenant's order and skip empty ones (`lib/landing.ts#getRenderableSections`).
 *
 * Every "Reservar" leads to the existing booking funnel (`/{slug}/reservar`), and each service's CTA
 * preselects that service (`?servicio=`) — the funnel itself is never duplicated here.
 *
 * Also used by the dashboard editor's preview (`/settings/landing`) with the DRAFT config, so it takes the
 * landing explicitly instead of reading `tenant.landing`. `preview` drops what only makes sense on the real
 * page (the JSON-LD and the fixed mobile CTA bar, which would cover the dashboard).
 */
export function LandingPage({
  tenant,
  landing,
  data,
  now = new Date(),
  preview = false,
}: {
  tenant: PublicTenantDto;
  landing: LandingConfig;
  data: LandingData;
  now?: Date;
  preview?: boolean;
}) {
  const sections = getRenderableSections(landing, data);
  const today = getTenantWeekday(tenant.timezone, now);
  const layout = LANDING_MOOD_LAYOUTS[tenant.mood];

  return (
    <>
      {preview ? null : (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: buildLocalBusinessJsonLd(tenant, landing) }} />
      )}

      <div className={cn("bg-surface", !preview && "pb-24 sm:pb-0")}>
        <LandingHero tenant={tenant} landing={landing} layout={layout} />
        <main>
          {sections.map((id) => (
            <LandingSection key={id} id={id} tenant={tenant} landing={landing} data={data} today={today} layout={layout} />
          ))}
        </main>
        <footer className="border-t border-border py-6">
          <div className={cn(PAGE_CONTAINER, "flex flex-wrap items-center justify-between gap-2 text-sm text-ink-muted")}>
            <p>{copy("landing.footer.copyright", { tenantName: tenant.name })}</p>
            <Link href={privacyHref(tenant.slug)} className={cn("underline underline-offset-2 hover:text-ink", FOCUS_OUTLINE)}>
              {copy("landing.footer.privacy")}
            </Link>
          </div>
        </footer>
      </div>

      {/* Mobile: the booking CTA stays at thumb reach while scrolling (from 640px the hero CTA is enough). */}
      {preview ? null : (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-surface/95 p-3 backdrop-blur sm:hidden">
          <Link href={bookingHref(tenant.slug)} className={cn(BOOK_LINK_CLASS, "w-full")}>
            {copy("landing.cta.book")}
          </Link>
        </div>
      )}
    </>
  );
}

function LandingHero({ tenant, landing, layout }: { tenant: PublicTenantDto; landing: LandingConfig; layout: LandingMoodLayout }) {
  return (
    <header>
      {tenant.coverImageUrl ? (
        <div className="relative aspect-[16/9] max-h-[420px] w-full overflow-hidden bg-[color-mix(in_oklab,var(--brand-primary)_14%,var(--surface))] sm:aspect-[21/9]">
          <LandingImage src={tenant.coverImageUrl} alt="" eager className="h-full w-full object-cover" />
        </div>
      ) : layout.heroOnBrand ? null : (
        // No cover: a brand-tinted band keeps the hero from reading as a blank page (never a generic gradient).
        <div aria-hidden="true" className="h-3 w-full bg-[var(--brand-primary)]" />
      )}
      <div className={PAGE_CONTAINER}>
        <div className={layout.hero}>
          <div className="landing-hero-row flex items-center gap-3">
            {tenant.logoUrl ? (
              <div className="flex size-14 shrink-0 items-center justify-center rounded-lg border border-border bg-white p-1">
                <LandingImage src={tenant.logoUrl} alt="" eager className="h-full w-full object-contain" />
              </div>
            ) : null}
            <h1 className={cn("mood-heading break-words", !layout.heroOnBrand && "text-ink", layout.heroTitle)}>{tenant.name}</h1>
          </div>
          {landing.hero.headline ? <p className={layout.heroHeadline}>{landing.hero.headline}</p> : null}
          {landing.hero.subheadline ? <p className={layout.heroSubheadline}>{landing.hero.subheadline}</p> : null}
          <Link
            href={bookingHref(tenant.slug)}
            className={cn(
              BOOK_LINK_CLASS,
              "landing-hero-cta mt-6 w-fit",
              // On the brand block the CTA inverts (surface fill, ink text): brand-on-brand would vanish.
              layout.heroOnBrand && "bg-surface text-ink hover:bg-surface/90",
            )}
          >
            {copy("landing.cta.book")}
          </Link>
        </div>
      </div>
    </header>
  );
}

function LandingSection({
  id,
  tenant,
  landing,
  data,
  today,
  layout,
}: {
  id: LandingSectionId;
  tenant: PublicTenantDto;
  landing: LandingConfig;
  data: LandingData;
  today: ReturnType<typeof getTenantWeekday>;
  layout: LandingMoodLayout;
}) {
  switch (id) {
    case "services":
      return <ServicesSection slug={tenant.slug} services={data.services} layout={layout} />;
    case "about":
      return landing.about ? <AboutSection about={landing.about} layout={layout} /> : null;
    case "team":
      return data.resources ? <TeamSection resources={data.resources} layout={layout} /> : null;
    case "gallery":
      return <GallerySection gallery={landing.gallery} layout={layout} />;
    case "hours":
      return <HoursSection businessHours={tenant.businessHours} today={today} layout={layout} />;
    case "contact":
      return <ContactSection contact={landing.contact} layout={layout} />;
    case "faq":
      return <FaqSection faq={landing.faq} layout={layout} />;
  }
}
