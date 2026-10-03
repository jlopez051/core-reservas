import Link from "next/link";
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { FOCUS_OUTLINE } from "@/components/public/styles";
import { copy, type PortalCopyKey } from "@/lib/public-copy";
import {
  bookingHref,
  buildLocalBusinessJsonLd,
  collageImages,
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
import { inverseSectionStyle, sectionToneOf } from "@/lib/landing-design";
import { resolveHeroActions, type HeroAction } from "@/lib/landing-extras";
import { isClosureDay } from "@/lib/closures";
import { bookLabel, sectionTitle } from "@/lib/landing-wording";
import type { LandingConfig, LandingSectionId, PublicResourceDto, PublicServiceDto, PublicTenantDto, Weekday } from "@/types/public";
import { AnnouncementBar, LandingFooter, LandingNav, MobileBookBar } from "./landing-chrome";
import { LandingImage } from "./landing-image";
import { NextSlotLine } from "./next-slot-line";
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
import { LANDING_CONTAINER, resolveLandingLayout, type LandingMoodLayout } from "./mood-layout";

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
  const status = getOpenStatus(tenant.businessHours, tenant.timezone, now, tenant.closures);
  const closedToday = isClosureDay(tenant.closures, tenant.timezone, now, 0);
  const layout = resolveLandingLayout(tenant.mood, landing.design);
  const descriptions = indexServiceDescriptions(landing);
  const profiles = indexTeamProfiles(landing);
  const inverseStyle = landing.design.sectionTones.some((item) => item.tone === "inverse") ? inverseSectionStyle(tenant.primaryColor) : undefined;

  return (
    <>
      {preview ? null : (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: buildLocalBusinessJsonLd(tenant, landing) }} />
      )}

      <div className={cn("bg-surface", !preview && "pb-24 sm:pb-0")}>
        <AnnouncementBar tenant={tenant} landing={landing} now={now} />
        <LandingNav tenant={tenant} landing={landing} sections={sections} layout={layout} sticky={!preview} onHome />
        <LandingHero tenant={tenant} landing={landing} status={status} layout={layout} nextSlot={resolveNextSlot(landing, data, preview)} />
        <LandingFacts tenant={tenant} landing={landing} today={today} closedToday={closedToday} layout={layout} />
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
              inverseStyle={inverseStyle}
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

/** `onDark`: the line sits on a photo or a brand band (cover hero), so it takes that surface's text colour. */
function OpenStatusLine({ status, onDark = false }: { status: OpenStatus | null; onDark?: boolean }) {
  if (!status) {
    return null;
  }
  const open = status.state === "open";
  return (
    <p className={cn("inline-flex items-center gap-2 text-sm font-medium", onDark ? "text-current" : "text-ink")}>
      <span
        aria-hidden="true"
        className={cn(
          "size-2 rounded-full",
          open
            ? "bg-status-confirmed shadow-[0_0_0_4px_color-mix(in_oklab,var(--status-confirmed)_25%,transparent)]"
            : onDark
              ? "bg-current opacity-60"
              : "bg-ink-disabled",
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

/**
 * The hero's two buttons (Hito 24c): what each does is the business's choice (`landing.heroActions`), resolved
 * with its fallbacks in `lib/landing-extras.ts#resolveHeroActions`.
 */
/**
 * Hito 25b: what the hero's "Próxima hora para reservar" line needs, or `null` when it is off. The editor preview has no
 * availability to ask for, so it shows a sample line instead of searching.
 */
type NextSlotSource = { kind: "live"; resources: PublicResourceDto[]; services: PublicServiceDto[] } | { kind: "sample" } | null;

function resolveNextSlot(landing: LandingConfig, data: LandingData, preview: boolean): NextSlotSource {
  if (!landing.heroActions.showNextSlot) {
    return null;
  }
  if (preview) {
    return { kind: "sample" };
  }
  return data.services && data.bookableResources ? { kind: "live", resources: data.bookableResources, services: data.services } : null;
}

function HeroCtas({
  tenant,
  landing,
  centered = false,
  onDark = false,
  bookClassName,
  nextSlot,
}: {
  tenant: PublicTenantDto;
  landing: LandingConfig;
  centered?: boolean;
  onDark?: boolean;
  /** Overrides the main button's colours where it would vanish (the brand-colour band). */
  bookClassName?: string;
  nextSlot: NextSlotSource;
}) {
  const { primary, secondary } = resolveHeroActions(tenant.slug, landing, tenant.name, sectionAnchor("services"));
  return (
    <>
      <div className={cn("mt-8 flex flex-wrap gap-3", centered && "justify-center")}>
        <HeroActionLink action={primary} className={cn(BOOK_LINK_CLASS, bookClassName)} />
        {secondary ? (
          <HeroActionLink
            action={secondary}
            className={cn(
              buttonVariants({ size: "lg", variant: "outline" }),
              "h-12 bg-transparent px-6 text-base font-semibold",
              onDark ? "border-current text-current hover:bg-white/10 hover:text-current" : "border-border-strong text-ink",
            )}
          />
        ) : null}
      </div>
      {nextSlot?.kind === "live" ? (
        <NextSlotLine
          tenant={{ slug: tenant.slug, businessHours: tenant.businessHours, timezone: tenant.timezone, closures: tenant.closures }}
          resources={nextSlot.resources}
          services={nextSlot.services}
          onDark={onDark}
          centered={centered}
        />
      ) : nextSlot?.kind === "sample" ? (
        <p className={cn("mt-4 text-sm font-medium", onDark ? "text-current opacity-90" : "text-ink-muted", centered && "text-center")}>
          {copy("landing.nextSlot.tomorrow", { time: "10:00" })}
        </p>
      ) : null}
    </>
  );
}

function HeroActionLink({ action, className }: { action: HeroAction; className: string }) {
  if (action.kind === "book") {
    return (
      <Link href={action.href} className={className}>
        {action.label}
      </Link>
    );
  }
  return (
    <a
      href={action.href}
      className={className}
      aria-label={action.ariaLabel ?? undefined}
      {...(action.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {action.label}
    </a>
  );
}

function LandingHero({
  tenant,
  landing,
  status,
  layout,
  nextSlot,
}: {
  tenant: PublicTenantDto;
  landing: LandingConfig;
  status: OpenStatus | null;
  layout: LandingMoodLayout;
  nextSlot: NextSlotSource;
}) {
  const { headline, subheadline } = landing.hero;
  const centered = layout.align === "center";

  if (layout.hero === "cover") {
    // The photo fills the first screen and the text sits on it, over a dark veil that keeps it readable
    // whatever the photo. Without a photo, a band of the brand colour with its own text colour.
    const photo = tenant.coverImageUrl;
    return (
      <div
        className={cn(
          "relative isolate overflow-hidden",
          photo ? "text-white" : "bg-[var(--brand-primary)] text-[var(--brand-on-primary)]",
        )}
      >
        {photo ? (
          <>
            <LandingImage src={photo} alt="" eager className="absolute inset-0 -z-20 h-full w-full object-cover" />
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(0_0_0/0.72),rgb(0_0_0/0.28))]" />
          </>
        ) : null}
        <div
          className={cn(
            LANDING_CONTAINER,
            "flex min-h-[64svh] flex-col justify-end py-12 lg:min-h-[76svh] lg:py-20",
            centered && "items-center text-center",
          )}
        >
          <OpenStatusLine status={status} onDark />
          <h1 className="mood-heading mt-5 max-w-4xl text-5xl leading-[1] break-words sm:text-7xl lg:text-8xl">{tenant.name}</h1>
          {headline ? <p className="mt-5 max-w-2xl text-xl leading-snug lg:text-2xl">{headline}</p> : null}
          {subheadline ? <p className="mt-2 max-w-xl text-base opacity-85">{subheadline}</p> : null}
          <HeroCtas
            tenant={tenant}
            landing={landing}
            centered={centered}
            onDark
            nextSlot={nextSlot}
            bookClassName={photo ? undefined : "bg-[var(--brand-on-primary)] text-[var(--brand-primary)] hover:bg-[var(--brand-on-primary)]/90"}
          />
        </div>
      </div>
    );
  }

  const photos = layout.hero === "collage" ? collageImages(tenant, landing) : [];
  if (layout.hero === "collage" && photos.length >= 2) {
    return (
      <div className={LANDING_CONTAINER}>
        <div className="grid items-center gap-8 py-8 lg:grid-cols-[1fr_1.15fr] lg:gap-14 lg:py-16">
          <div>
            <OpenStatusLine status={status} />
            <h1 className="mood-heading mt-5 text-5xl leading-[0.98] tracking-[-0.03em] break-words text-ink sm:text-6xl lg:text-7xl">{tenant.name}</h1>
            {headline ? <p className="mt-5 max-w-xl text-xl leading-snug text-ink">{headline}</p> : null}
            {subheadline ? <p className="mt-2 max-w-xl text-base text-ink-muted">{subheadline}</p> : null}
            <HeroCtas tenant={tenant} landing={landing} nextSlot={nextSlot} />
          </div>
          <ul aria-hidden="true" className="grid h-80 grid-cols-2 grid-rows-2 gap-2.5 sm:h-[26rem] lg:h-[32rem]">
            {photos.map((url, index) => (
              <li
                key={url + index}
                className={cn(
                  "overflow-hidden bg-[color-mix(in_oklab,var(--brand-primary)_10%,var(--card))]",
                  layout.imageRadius,
                  index === 0 && "row-span-2",
                  photos.length === 2 && index === 1 && "row-span-2",
                )}
              >
                <LandingImage src={url} alt="" eager={index === 0} className="h-full w-full object-cover" />
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  if (layout.hero === "masthead") {
    return (
      <div className="pt-12 lg:pt-20">
        <div className={cn(LANDING_CONTAINER, "text-center")}>
          <h1 className="mood-heading mx-auto max-w-4xl text-5xl leading-[1.02] break-words text-ink sm:text-7xl lg:text-8xl">{tenant.name}</h1>
          {headline ? <p className="mood-heading mx-auto mt-6 max-w-2xl text-xl leading-snug text-ink italic lg:text-2xl">{headline}</p> : null}
          {subheadline ? <p className="mx-auto mt-3 max-w-xl text-base text-ink-muted">{subheadline}</p> : null}
          <HeroCtas tenant={tenant} landing={landing} centered nextSlot={nextSlot} />
          <div className="mt-5">
            <OpenStatusLine status={status} />
          </div>
        </div>
        <CoverMedia tenant={tenant} className={cn("mt-12 w-full lg:mt-16", tenant.coverImageUrl ? "h-72 sm:h-96 lg:h-[32rem]" : "h-28 sm:h-36")} />
      </div>
    );
  }

  // "split", and "collage" with fewer than two photos (a collage of one photo is just a split).
  return (
    <div className={LANDING_CONTAINER}>
      <div className="grid items-center gap-8 py-8 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:py-16">
        <div className="order-2 lg:order-1">
          <OpenStatusLine status={status} />
          <h1 className="mood-heading mt-5 text-5xl leading-[0.98] tracking-[-0.035em] break-words text-ink sm:text-6xl lg:text-7xl">{tenant.name}</h1>
          {headline ? <p className="mt-5 max-w-xl text-xl leading-snug text-ink">{headline}</p> : null}
          {subheadline ? <p className="mt-2 max-w-xl text-base text-ink-muted">{subheadline}</p> : null}
          <HeroCtas tenant={tenant} landing={landing} nextSlot={nextSlot} />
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
  closedToday,
  layout,
}: {
  tenant: PublicTenantDto;
  landing: LandingConfig;
  today: Weekday | null;
  /** Hito 25a: today is inside one of the business's closures. */
  closedToday: boolean;
  layout: LandingMoodLayout;
}) {
  const todayWindow = today && !closedToday ? getWeeklyHours(tenant.businessHours).find((row) => row.weekday === today)?.window : undefined;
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
  inverseStyle,
}: {
  id: LandingSectionId;
  tenant: PublicTenantDto;
  landing: LandingConfig;
  data: LandingData;
  today: Weekday | null;
  layout: LandingMoodLayout;
  descriptions: Map<string, string>;
  profiles: Map<string, LandingConfig["teamProfiles"][number]>;
  inverseStyle: CSSProperties | undefined;
}) {
  const title = sectionTitle(landing, id);
  const tone = sectionToneOf(landing, id);
  switch (id) {
    case "services":
      return <ServicesSection slug={tenant.slug} services={data.services} descriptions={descriptions} layout={layout} title={title} tone={tone} toneStyle={inverseStyle} />;
    case "products":
      return data.products ? <ProductsSection slug={tenant.slug} products={data.products} layout={layout} title={title} tone={tone} toneStyle={inverseStyle} /> : null;
    case "about":
      return landing.about ? <AboutSection about={landing.about} layout={layout} title={title} tone={tone} toneStyle={inverseStyle} /> : null;
    case "highlights":
      return <HighlightsSection highlights={landing.highlights} layout={layout} title={title} tone={tone} toneStyle={inverseStyle} />;
    case "team":
      return data.resources ? <TeamSection slug={tenant.slug} resources={data.resources} profiles={profiles} layout={layout} title={title} tone={tone} toneStyle={inverseStyle} /> : null;
    case "gallery":
      return <GallerySection gallery={landing.gallery} layout={layout} tenantName={tenant.name} title={title} tone={tone} toneStyle={inverseStyle} />;
    case "testimonials":
      return <TestimonialsSection testimonials={landing.testimonials} layout={layout} title={title} tone={tone} toneStyle={inverseStyle} />;
    case "hours":
      return <HoursSection businessHours={tenant.businessHours} today={today} layout={layout} title={title} tone={tone} toneStyle={inverseStyle} />;
    case "contact":
      return <ContactSection contact={landing.contact} layout={layout} title={title} tone={tone} toneStyle={inverseStyle} />;
    case "faq":
      return <FaqSection faq={landing.faq} layout={layout} title={title} tone={tone} toneStyle={inverseStyle} />;
  }
}
