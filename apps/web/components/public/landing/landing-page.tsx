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
  whatsappHref,
  type LandingData,
  type OpenStatus,
} from "@/lib/landing";
import { bookLabel, sectionTitle } from "@/lib/landing-wording";
import type { LandingConfig, LandingSectionId, PublicTenantDto, Weekday } from "@/types/public";
import { LandingFooter, LandingNav, MobileBookBar } from "./landing-chrome";
import { LandingImage } from "./landing-image";
import {
  AboutSection,
  BOOK_LINK_CLASS,
  ContactSection,
  FaqSection,
  GallerySection,
  HighlightsSection,
  HoursSection,
  ProductsSection,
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
        <LandingNav tenant={tenant} landing={landing} sections={sections} layout={layout} sticky={!preview} onHome />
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
          <LandingFinal slug={tenant.slug} label={bookLabel(landing)} layout={layout} />
        </main>
        <LandingFooter tenant={tenant} landing={landing} layout={layout} />
      </div>

      {preview ? null : (
        <MobileBookBar href={bookingHref(tenant.slug)} label={bookLabel(landing)} whatsapp={landing.contact.whatsapp} tenantName={tenant.name} />
      )}
    </>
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

function OpenStatusLine({ status }: { status: OpenStatus | null }) {
  if (!status) {
    return null;
  }
  const open = status.state === "open";
  return (
    <p className="inline-flex items-center gap-2 text-sm font-medium text-ink">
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
function CoverMedia({ tenant, className }: { tenant: PublicTenantDto; className: string }) {
  return (
    <div className={cn("relative overflow-hidden", className)}>
      <div aria-hidden="true" className="mood-pattern absolute inset-0" />
      {tenant.coverImageUrl ? (
        <LandingImage src={tenant.coverImageUrl} alt="" eager className="absolute inset-0 h-full w-full object-cover" />
      ) : null}
    </div>
  );
}

function HeroCtas({ slug, label, centered = false }: { slug: string; label: string; centered?: boolean }) {
  return (
    <div className={cn("mt-8 flex flex-wrap gap-3", centered && "justify-center")}>
      <Link href={bookingHref(slug)} className={BOOK_LINK_CLASS}>
        {label}
      </Link>
      <a
        href={`#${sectionAnchor("services")}`}
        className={cn(
          buttonVariants({ size: "lg", variant: "outline" }),
          "h-12 border-border-strong bg-transparent px-6 text-base font-semibold text-ink",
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
          <HeroCtas slug={tenant.slug} label={bookLabel(landing)} centered />
          <div className="mt-5">
            <OpenStatusLine status={status} />
          </div>
        </div>
        <CoverMedia tenant={tenant} className={cn("mt-12 w-full lg:mt-16", tenant.coverImageUrl ? "h-72 sm:h-96 lg:h-[32rem]" : "h-28 sm:h-36")} />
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
          <HeroCtas slug={tenant.slug} label={bookLabel(landing)} />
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
  const { address, mapsUrl, phone, whatsapp } = landing.contact;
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
        {whatsapp ? (
          <div className={layout.factItem}>
            <dt className="text-sm text-ink-muted">{copy("landing.contact.whatsapp")}</dt>
            <dd className="mt-0.5">
              <a href={whatsappHref(whatsapp)} target="_blank" rel="noopener noreferrer" className={linkClass}>
                {copy("landing.contact.whatsappAction")}
              </a>
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

function LandingFinal({ slug, label, layout }: { slug: string; label: string; layout: LandingMoodLayout }) {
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
            {label}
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
  const title = sectionTitle(landing, id);
  switch (id) {
    case "services":
      return <ServicesSection slug={tenant.slug} services={data.services} descriptions={descriptions} layout={layout} title={title} />;
    case "products":
      return data.products ? <ProductsSection slug={tenant.slug} products={data.products} layout={layout} title={title} /> : null;
    case "about":
      return landing.about ? <AboutSection about={landing.about} layout={layout} title={title} /> : null;
    case "highlights":
      return <HighlightsSection highlights={landing.highlights} layout={layout} title={title} />;
    case "team":
      return data.resources ? <TeamSection slug={tenant.slug} resources={data.resources} profiles={profiles} layout={layout} title={title} /> : null;
    case "gallery":
      return <GallerySection gallery={landing.gallery} layout={layout} title={title} />;
    case "testimonials":
      return <TestimonialsSection testimonials={landing.testimonials} layout={layout} title={title} />;
    case "hours":
      return <HoursSection businessHours={tenant.businessHours} today={today} layout={layout} title={title} />;
    case "contact":
      return <ContactSection contact={landing.contact} layout={layout} title={title} />;
    case "faq":
      return <FaqSection faq={landing.faq} layout={layout} title={title} />;
  }
}
