import Link from "next/link";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { FOCUS_OUTLINE } from "@/components/public/styles";
import { copy, type PortalCopyKey } from "@/lib/public-copy";
import {
  bookingHref,
  buildLocalBusinessJsonLd,
  getOpenStatus,
  getRenderableSections,
  getTenantWeekday,
  getWeeklyHours,
  indexServiceDescriptions,
  indexTeamProfiles,
  telHref,
  type LandingData,
  type OpenStatus,
} from "@/lib/landing";
import { privacyHref } from "@/lib/privacy-policy";
import type { LandingConfig, LandingSectionId, PublicTenantDto, Weekday } from "@/types/public";
import { LandingImage } from "./landing-image";
import {
  AboutSection,
  BOOK_LINK_CLASS,
  ContactSection,
  FaqSection,
  GallerySection,
  HighlightsSection,
  HoursSection,
  sectionAnchor,
  ServicesSection,
  TeamSection,
  TestimonialsSection,
} from "./landing-sections";
import { LANDING_CONTAINER, LANDING_MOOD_LAYOUTS, type LandingMoodLayout } from "./mood-layout";

/**
 * Per-tenant landing page (Hito 20d, redesigned in Hito 21d, `docs/hitos/21d_landing_rediseno.md`), rendered at
 * `/{slug}` when the tenant has PUBLISHED one (`tenant.landing !== null`). Fixed parts: top navigation, hero
 * (with the live open/closed status), the hours/address/phone strip, a closing "book" block and the footer.
 * The middle sections follow the tenant's order and skip empty ones (`lib/landing.ts#getRenderableSections`).
 *
 * Every "Reservar" leads to the existing booking funnel (`/{slug}/reservar`), and each service's button
 * preselects that service (`?servicio=`) — the funnel itself is never duplicated here.
 *
 * Also used by the dashboard editor's preview (`/settings/landing`) with the DRAFT config, so it takes the
 * landing explicitly instead of reading `tenant.landing`. `preview` drops what only makes sense on the real
 * page (the JSON-LD, the sticky navigation and the fixed mobile bar, which would cover the dashboard).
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
  const status = getOpenStatus(tenant.businessHours, tenant.timezone, now);
  const layout = LANDING_MOOD_LAYOUTS[tenant.mood];
  const descriptions = indexServiceDescriptions(landing);
  const profiles = indexTeamProfiles(landing);

  return (
    <>
      {preview ? null : (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: buildLocalBusinessJsonLd(tenant, landing) }} />
      )}

      <div className={cn("bg-surface", !preview && "pb-24 sm:pb-0")}>
        <LandingNav tenant={tenant} sections={sections} layout={layout} sticky={!preview} />
        <LandingHero tenant={tenant} landing={landing} status={status} layout={layout} />
        <LandingFacts tenant={tenant} landing={landing} today={today} layout={layout} />
        <main>
          {sections.map((id) => (
            <LandingSection
              key={id}
              id={id}
              tenant={tenant}
              landing={landing}
              data={data}
              today={today}
              layout={layout}
              descriptions={descriptions}
              profiles={profiles}
            />
          ))}
          <LandingFinal slug={tenant.slug} layout={layout} />
        </main>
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
      </div>

      {/* Mobile: the booking button stays at thumb reach while scrolling (from 640px the navigation has it). */}
      {preview ? null : (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 p-3 backdrop-blur sm:hidden">
          <Link href={bookingHref(tenant.slug)} className={cn(BOOK_LINK_CLASS, "w-full")}>
            {copy("landing.cta.book")}
          </Link>
        </div>
      )}
    </>
  );
}

/** The sections worth a link in the top navigation, when they are on the page. */
const NAV_SECTIONS: Array<{ id: LandingSectionId; label: PortalCopyKey }> = [
  { id: "services", label: "landing.services.title" },
  { id: "about", label: "landing.about.title" },
  { id: "team", label: "landing.team.title" },
  { id: "hours", label: "landing.hours.title" },
  { id: "contact", label: "landing.nav.contact" },
];

function LandingNav({
  tenant,
  sections,
  layout,
  sticky,
}: {
  tenant: PublicTenantDto;
  sections: LandingSectionId[];
  layout: LandingMoodLayout;
  sticky: boolean;
}) {
  const links = NAV_SECTIONS.filter((item) => sections.includes(item.id));
  return (
    <header className={cn(sticky && "sticky top-0 z-20", layout.nav)}>
      <div className={cn(LANDING_CONTAINER, "flex h-16 items-center gap-6")}>
        <span className="mr-auto flex min-w-0 items-center gap-3">
          {tenant.logoUrl ? (
            <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-white p-0.5">
              <LandingImage src={tenant.logoUrl} alt="" eager className="h-full w-full object-contain" />
            </span>
          ) : null}
          <span className={cn("truncate", layout.navName)}>{tenant.name}</span>
        </span>
        <nav aria-label={copy("landing.nav.label")} className="hidden md:block">
          <ul className="flex items-center gap-6">
            {links.map((item) => (
              <li key={item.id}>
                <a href={`#${sectionAnchor(item.id)}`} className={cn("text-sm text-ink-muted hover:text-ink", FOCUS_OUTLINE)}>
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

const WEEKDAY_INLINE: Record<Weekday, PortalCopyKey> = {
  mon: "landing.weekdayInline.mon",
  tue: "landing.weekdayInline.tue",
  wed: "landing.weekdayInline.wed",
  thu: "landing.weekdayInline.thu",
  fri: "landing.weekdayInline.fri",
  sat: "landing.weekdayInline.sat",
  sun: "landing.weekdayInline.sun",
};

function statusText(status: OpenStatus): string {
  if (status.state === "open") {
    return copy("landing.status.open", { time: status.closesAt });
  }
  if (!status.opensAt) {
    return copy("landing.status.closed");
  }
  const { day, time } = status.opensAt;
  if (day === "today") return copy("landing.status.opensToday", { time });
  if (day === "tomorrow") return copy("landing.status.opensTomorrow", { time });
  return copy("landing.status.opensOn", { weekday: copy(WEEKDAY_INLINE[day]), time });
}

function OpenStatusLine({ status, onBrand = false }: { status: OpenStatus | null; onBrand?: boolean }) {
  if (!status) {
    return null;
  }
  const open = status.state === "open";
  return (
    <p
      className={cn(
        "inline-flex items-center gap-2 text-sm font-medium",
        onBrand ? "rounded-full bg-[color-mix(in_oklab,var(--brand-on-primary)_14%,transparent)] px-3 py-1" : "text-ink",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-2 rounded-full",
          open ? "bg-status-confirmed shadow-[0_0_0_4px_color-mix(in_oklab,var(--status-confirmed)_25%,transparent)]" : "bg-ink-disabled",
        )}
      />
      {statusText(status)}
    </p>
  );
}

/** The cover photo, or the Mood's generated pattern when there is none (never an empty box). */
function CoverMedia({ tenant, className, shape }: { tenant: PublicTenantDto; className: string; shape?: "tall" }) {
  return (
    <div className={cn("relative overflow-hidden", className)}>
      <div aria-hidden="true" data-shape={shape} className="mood-pattern absolute inset-0" />
      {tenant.coverImageUrl ? (
        <LandingImage src={tenant.coverImageUrl} alt="" eager className="absolute inset-0 h-full w-full object-cover" />
      ) : null}
    </div>
  );
}

function HeroCtas({ slug, inverted = false, centered = false }: { slug: string; inverted?: boolean; centered?: boolean }) {
  return (
    <div className={cn("mt-8 flex flex-wrap gap-3", centered && "justify-center")}>
      <Link href={bookingHref(slug)} className={cn(BOOK_LINK_CLASS, inverted && "bg-surface text-ink hover:bg-surface/90")}>
        {copy("landing.cta.book")}
      </Link>
      <a
        href={`#${sectionAnchor("services")}`}
        className={cn(
          buttonVariants({ size: "lg", variant: "outline" }),
          "h-12 bg-transparent px-6 text-base font-semibold",
          inverted
            ? "border-[color-mix(in_oklab,var(--brand-on-primary)_60%,transparent)] text-brand-on-primary hover:bg-[color-mix(in_oklab,var(--brand-on-primary)_12%,transparent)]"
            : "border-border-strong text-ink",
        )}
      >
        {copy("landing.cta.seeServices")}
      </a>
    </div>
  );
}

function LandingHero({
  tenant,
  landing,
  status,
  layout,
}: {
  tenant: PublicTenantDto;
  landing: LandingConfig;
  status: OpenStatus | null;
  layout: LandingMoodLayout;
}) {
  const { headline, subheadline } = landing.hero;

  if (layout.hero === "masthead") {
    return (
      <div className="pt-12 lg:pt-20">
        <div className={cn(LANDING_CONTAINER, "text-center")}>
          <h1 className="mood-heading mx-auto max-w-4xl text-5xl leading-[1.02] break-words text-ink sm:text-7xl lg:text-8xl">{tenant.name}</h1>
          {headline ? <p className="mood-heading mx-auto mt-6 max-w-2xl text-xl leading-snug text-ink italic lg:text-2xl">{headline}</p> : null}
          {subheadline ? <p className="mx-auto mt-3 max-w-xl text-base text-ink-muted">{subheadline}</p> : null}
          <HeroCtas slug={tenant.slug} centered />
          <div className="mt-5">
            <OpenStatusLine status={status} />
          </div>
        </div>
        <CoverMedia tenant={tenant} className={cn("mt-12 w-full lg:mt-16", tenant.coverImageUrl ? "h-72 sm:h-96 lg:h-[32rem]" : "h-28 sm:h-36")} />
      </div>
    );
  }

  if (layout.hero === "block") {
    return (
      <div className={cn(LANDING_CONTAINER, "pt-2")}>
        <div className="relative grid items-center gap-8 overflow-hidden rounded-[var(--radius-corner-accent)_calc(var(--radius)*2.8)_calc(var(--radius)*2.8)_calc(var(--radius)*2.8)] bg-brand-primary px-6 pt-10 pb-16 text-brand-on-primary sm:px-12 lg:grid-cols-[1.1fr_0.9fr] lg:pt-16 lg:pb-20">
          <span aria-hidden="true" className="absolute -top-24 -right-24 size-72 rounded-full bg-[color-mix(in_oklab,var(--brand-on-primary)_12%,transparent)]" />
          <span aria-hidden="true" className="absolute -bottom-36 left-[38%] size-64 rounded-full bg-[color-mix(in_oklab,black_14%,transparent)]" />
          <div className="relative">
            <OpenStatusLine status={status} onBrand />
            <h1 className="mood-heading mt-5 text-5xl leading-[0.98] break-words text-brand-on-primary lg:text-7xl">{tenant.name}</h1>
            {headline ? <p className="mt-5 max-w-xl text-xl leading-snug">{headline}</p> : null}
            {subheadline ? <p className="mt-2 max-w-xl text-base opacity-85">{subheadline}</p> : null}
            <HeroCtas slug={tenant.slug} inverted />
          </div>
          <CoverMedia
            tenant={tenant}
            shape="tall"
            className="relative ml-auto aspect-[4/5] w-3/5 rotate-2 rounded-t-full rounded-b-[calc(var(--radius)*1.4)] shadow-[0_0_0_8px_color-mix(in_oklab,var(--brand-on-primary)_18%,transparent)] lg:w-full"
          />
        </div>
      </div>
    );
  }

  return (
    <div className={LANDING_CONTAINER}>
      <div className="grid items-center gap-8 py-8 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:py-16">
        <div className="order-2 lg:order-1">
          <OpenStatusLine status={status} />
          <h1 className="mood-heading mt-5 text-5xl leading-[0.98] tracking-[-0.035em] break-words text-ink sm:text-6xl lg:text-7xl">{tenant.name}</h1>
          {headline ? <p className="mt-5 max-w-xl text-xl leading-snug text-ink">{headline}</p> : null}
          {subheadline ? <p className="mt-2 max-w-xl text-base text-ink-muted">{subheadline}</p> : null}
          <HeroCtas slug={tenant.slug} />
        </div>
        <CoverMedia tenant={tenant} className="order-1 aspect-[4/3] rounded-[calc(var(--radius)*1.4)] lg:order-2 lg:aspect-[5/4]" />
      </div>
    </div>
  );
}

/** Today's hours, the address and the phone: what most visitors look for first. */
function LandingFacts({
  tenant,
  landing,
  today,
  layout,
}: {
  tenant: PublicTenantDto;
  landing: LandingConfig;
  today: Weekday | null;
  layout: LandingMoodLayout;
}) {
  const todayWindow = today ? getWeeklyHours(tenant.businessHours).find((row) => row.weekday === today)?.window : undefined;
  const { address, mapsUrl, phone } = landing.contact;
  const linkClass = cn("font-semibold text-ink underline underline-offset-4", FOCUS_OUTLINE);
  return (
    <div className={LANDING_CONTAINER}>
      <dl className={layout.facts}>
        {today ? (
          <div className={layout.factItem}>
            <dt className="text-sm text-ink-muted">{copy("landing.facts.today")}</dt>
            <dd className="mood-figure mt-0.5 font-semibold text-ink">
              {todayWindow ? `${todayWindow.open} – ${todayWindow.close}` : copy("landing.facts.closedToday")}
            </dd>
          </div>
        ) : null}
        {address ? (
          <div className={layout.factItem}>
            <dt className="text-sm text-ink-muted">{copy("landing.facts.address")}</dt>
            <dd className="mt-0.5 min-w-0 break-words">
              {mapsUrl ? (
                <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
                  {address}
                </a>
              ) : (
                <span className="font-semibold text-ink">{address}</span>
              )}
            </dd>
          </div>
        ) : null}
        {phone ? (
          <div className={layout.factItem}>
            <dt className="text-sm text-ink-muted">{copy("landing.contact.phone")}</dt>
            <dd className="mt-0.5">
              <a href={telHref(phone)} className={linkClass}>
                {phone}
              </a>
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

function LandingFinal({ slug, layout }: { slug: string; layout: LandingMoodLayout }) {
  return (
    <section aria-labelledby="landing-final-title" className={layout.section}>
      <div className={LANDING_CONTAINER}>
        <div className={layout.final}>
          <div>
            <h2 id="landing-final-title" className={cn("mood-heading", layout.finalTitle)}>
              {copy("landing.final.title")}
            </h2>
            <p className="mt-2 text-base opacity-80">{copy("landing.final.text")}</p>
          </div>
          <Link href={bookingHref(slug)} className={cn(BOOK_LINK_CLASS, layout.finalButton)}>
            {copy("landing.cta.book")}
          </Link>
        </div>
      </div>
    </section>
  );
}

function LandingSection({
  id,
  tenant,
  landing,
  data,
  today,
  layout,
  descriptions,
  profiles,
}: {
  id: LandingSectionId;
  tenant: PublicTenantDto;
  landing: LandingConfig;
  data: LandingData;
  today: Weekday | null;
  layout: LandingMoodLayout;
  descriptions: Map<string, string>;
  profiles: Map<string, LandingConfig["teamProfiles"][number]>;
}) {
  switch (id) {
    case "services":
      return <ServicesSection slug={tenant.slug} services={data.services} descriptions={descriptions} layout={layout} />;
    case "about":
      return landing.about ? <AboutSection about={landing.about} layout={layout} /> : null;
    case "highlights":
      return <HighlightsSection highlights={landing.highlights} layout={layout} />;
    case "team":
      return data.resources ? <TeamSection resources={data.resources} profiles={profiles} layout={layout} /> : null;
    case "gallery":
      return <GallerySection gallery={landing.gallery} layout={layout} />;
    case "testimonials":
      return <TestimonialsSection testimonials={landing.testimonials} layout={layout} />;
    case "hours":
      return <HoursSection businessHours={tenant.businessHours} today={today} layout={layout} />;
    case "contact":
      return <ContactSection contact={landing.contact} layout={layout} />;
    case "faq":
      return <FaqSection faq={landing.faq} layout={layout} />;
  }
}
