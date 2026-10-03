import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { FOCUS_OUTLINE } from "@/components/public/styles";
import { copy, type PortalCopyKey } from "@/lib/public-copy";
import { formatServicePrice } from "@/lib/public-format";
import { bookingHref, getWeeklyHours, productHref, serviceDescriptionOf, serviceHref, teamMemberHref, telHref, whatsappHref } from "@/lib/landing";
import type { LandingConfig, LandingSectionTone, PublicBusinessHours, PublicProductDto, PublicResourceDto, PublicServiceDto, Weekday } from "@/types/public";
import { LandingImage } from "./landing-image";
import { LANDING_CONTAINER, type LandingMoodLayout } from "./mood-layout";

/**
 * The middle sections of the per-tenant landing (Hito 20d, redesigned in Hito 21d,
 * `docs/hitos/21d_landing_rediseno.md`). Server Components (indexable HTML, zero client JS except
 * `LandingImage`'s error fallback). Every tenant text is rendered as React TEXT (never HTML); every colour
 * comes from the portal and Mood tokens. Words come from `lib/public-copy.ts`.
 *
 * Composition varies per Mood through `./mood-layout.ts#LANDING_MOOD_LAYOUTS`: the services and testimonials
 * sections switch layout, the rest take the Mood's class strings. Headings and figures use
 * `.mood-heading`/`.mood-figure` (`app/globals.css`), so each Mood's font family reaches the landing.
 */

export const BOOK_LINK_CLASS = cn(buttonVariants({ size: "lg" }), "h-12 px-6 text-base font-semibold");
const BOOK_LINK_SMALL_CLASS = cn(buttonVariants({ size: "sm" }), "h-9 px-4 text-sm font-semibold");
const TEXT_LINK_CLASS = cn("font-medium text-ink underline underline-offset-4", FOCUS_OUTLINE);

/** Anchor id of a section, also used by the top navigation. */
export function sectionAnchor(id: string): string {
  return `seccion-${id}`;
}

/** Hito 24b: background of a section (`LandingDesign.sectionTones`); `toneStyle` is the inverse band's palette. */
export interface SectionToneProps {
  tone?: LandingSectionTone;
  toneStyle?: CSSProperties;
}

const TONE_CLASS: Record<LandingSectionTone, string> = {
  plain: "",
  tint: "bg-[color-mix(in_oklab,var(--brand-primary)_7%,var(--surface))]",
  // The inline palette redefines `--surface`/`--ink`/... for the band, so every child keeps its own tokens.
  inverse: "bg-surface text-ink",
};

export function SectionShell({
  id,
  title,
  note,
  layout,
  tone = "plain",
  toneStyle,
  children,
}: {
  id: string;
  title: string;
  note?: ReactNode;
  layout: LandingMoodLayout;
  children: ReactNode;
} & SectionToneProps) {
  const headingId = `landing-${id}-title`;
  return (
    <section
      id={sectionAnchor(id)}
      aria-labelledby={headingId}
      data-tone={tone}
      style={tone === "inverse" ? toneStyle : undefined}
      className={cn("scroll-mt-20", layout.section, TONE_CLASS[tone])}
    >
      <div className={LANDING_CONTAINER}>
        <div className={layout.inner}>
          <div className={layout.sectionHead}>
            <h2 id={headingId} className={cn("mood-heading text-ink", layout.sectionTitle)}>
              {title}
            </h2>
            {note ? <p className="text-sm text-ink-muted">{note}</p> : null}
          </div>
          {children}
        </div>
      </div>
    </section>
  );
}

export function ServicePrice({ service, className }: { service: PublicServiceDto; className?: string }) {
  const price = formatServicePrice(service.price);
  return price ? <span className={cn("mood-figure text-ink", className)}>{copy("service.price", { price })}</span> : null;
}

function ServiceBookLink({ slug, service, className }: { slug: string; service: PublicServiceDto; className?: string }) {
  return (
    <Link
      href={bookingHref(slug, service.id)}
      aria-label={copy("landing.cta.bookService.aria", { serviceName: service.name })}
      className={className}
    >
      {copy("landing.cta.book")}
    </Link>
  );
}

/** The service's name, linked to its public page (Hito 23b). Underlined on hover only: the list stays calm. */
function ServiceNameLink({ slug, service }: { slug: string; service: PublicServiceDto }) {
  return (
    <Link href={serviceHref(slug, service.id)} className={cn("underline-offset-4 hover:underline", FOCUS_OUTLINE)}>
      {service.name}
    </Link>
  );
}

export function ServicesSection({
  tone,
  toneStyle,
  slug,
  services,
  descriptions,
  layout,
  id = "services",
  title = copy("landing.services.title"),
}: {
  /** Hito 23b: the detail pages reuse this list under another heading ("Otros servicios"). */
  id?: string;
  title?: string;
  slug: string;
  services: PublicServiceDto[] | null;
  descriptions: Map<string, string>;
  layout: LandingMoodLayout;
} & SectionToneProps) {
  return (
    <SectionShell id={id} title={title} note={copy("step1.payNote")} layout={layout} tone={tone} toneStyle={toneStyle}>
      {services === null ? (
        <p className="text-sm text-ink-muted">
          {copy("landing.services.loadError")}{" "}
          <Link href={bookingHref(slug)} className={TEXT_LINK_CLASS}>
            {copy("landing.cta.book")}
          </Link>
        </p>
      ) : layout.services === "cards" ? (
        // Centred Moods: a short list stays centred under the heading instead of hugging the left edge.
        <ul className={cn("gap-5", layout.align === "center" ? "flex flex-wrap justify-center" : "grid sm:grid-cols-2 lg:grid-cols-3")}>
          {services.map((service) => {
            const description = serviceDescriptionOf(service, descriptions);
            return (
              <li
                key={service.id}
                className={cn(
                  "flex flex-col overflow-hidden rounded-[var(--radius)] border border-border bg-card",
                  layout.align === "center" && "w-full sm:w-[calc((100%-1.25rem)/2)] lg:w-[calc((100%-2.5rem)/3)]",
                )}
              >
                <div className={cn("relative aspect-[4/3] overflow-hidden bg-[color-mix(in_oklab,var(--brand-primary)_10%,var(--card))]")}>
                  <div aria-hidden="true" className="mood-pattern absolute inset-0" />
                  {service.imageUrl ? <LandingImage src={service.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="mood-heading text-xl leading-snug text-ink">
                    <ServiceNameLink slug={slug} service={service} />
                  </h3>
                  {description ? <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{description}</p> : null}
                  <div className="mt-auto flex items-center justify-between gap-4 pt-5">
                    <p className="text-sm text-ink-muted">
                      <span className="mood-figure">{copy("service.durationMin", { durationMin: service.durationMin })}</span>
                      {" · "}
                      <ServicePrice service={service} className="text-base" />
                    </p>
                    <ServiceBookLink slug={slug} service={service} className={BOOK_LINK_SMALL_CLASS} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : layout.services === "table" ? (
        <ul className="border-t border-ink">
          {services.map((service) => (
            <li
              key={service.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-3 border-b border-border py-5 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]"
            >
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-ink">
                  <ServiceNameLink slug={slug} service={service} />
                </h3>
                {serviceDescriptionOf(service, descriptions) ? <p className="mt-0.5 text-sm text-ink-muted">{serviceDescriptionOf(service, descriptions)}</p> : null}
              </div>
              <span className="mood-figure hidden text-sm text-ink-muted sm:block">
                {copy("service.durationMin", { durationMin: service.durationMin })}
              </span>
              <ServicePrice service={service} className="text-right text-xl" />
              <div className="col-span-2 flex items-center justify-between gap-4 sm:col-span-1">
                <span className="mood-figure text-sm text-ink-muted sm:hidden">
                  {copy("service.durationMin", { durationMin: service.durationMin })}
                </span>
                <ServiceBookLink slug={slug} service={service} className={BOOK_LINK_SMALL_CLASS} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="grid gap-x-16 md:grid-cols-2">
          {services.map((service) => (
            <li key={service.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 border-t border-border py-6">
              <h3 className="mood-heading text-2xl leading-snug text-ink">
                <ServiceNameLink slug={slug} service={service} />
              </h3>
              <ServicePrice service={service} className="text-2xl" />
              <p className="text-sm text-ink-muted">
                {serviceDescriptionOf(service, descriptions) ? `${serviceDescriptionOf(service, descriptions)} ` : ""}
                <span className="mood-figure whitespace-nowrap">{copy("service.durationMin", { durationMin: service.durationMin })}</span>
              </p>
              <ServiceBookLink slug={slug} service={service} className={cn("self-end text-sm whitespace-nowrap", TEXT_LINK_CLASS, "font-semibold")} />
            </li>
          ))}
        </ul>
      )}
    </SectionShell>
  );
}

/** A product's price, same formatting as a service's. */
export function ProductPrice({ product, className }: { product: PublicProductDto; className?: string }) {
  const price = formatServicePrice(product.price);
  return price ? <span className={cn("mood-figure text-ink", className)}>{copy("service.price", { price })}</span> : null;
}

/** Product photo, or the Mood's generated pattern when there is none (never an empty box). */
export function ProductMedia({ product, className, eager = false }: { product: PublicProductDto; className?: string; eager?: boolean }) {
  return (
    <div className={cn("relative overflow-hidden bg-card", className)}>
      <div aria-hidden="true" className="mood-pattern absolute inset-0 opacity-60" />
      {product.imageUrl ? (
        <LandingImage src={product.imageUrl} alt="" eager={eager} className="absolute inset-0 h-full w-full object-cover" />
      ) : null}
    </div>
  );
}

/**
 * Products the business sells (Hito 23b): a shop window, never a checkout. Each card links to the product's
 * page; the whole card is the link target (`::after`), the name its accessible label.
 */
export function ProductsSection({
  tone,
  toneStyle,
  slug,
  products,
  layout,
  id = "products",
  title = copy("landing.products.title"),
}: {
  slug: string;
  products: PublicProductDto[];
  layout: LandingMoodLayout;
  id?: string;
  title?: string;
} & SectionToneProps) {
  return (
    <SectionShell id={id} title={title} note={copy("landing.products.note")} layout={layout} tone={tone} toneStyle={toneStyle}>
      <ul className="grid grid-cols-2 gap-x-5 gap-y-8 lg:grid-cols-4">
        {products.map((product) => (
          <li key={product.id} className="group relative flex flex-col">
            <ProductMedia product={product} className={cn("aspect-square w-full", layout.imageRadius)} />
            <h3 className="mt-3 text-base font-semibold text-ink">
              <Link href={productHref(slug, product.id)} className={cn("after:absolute after:inset-0 underline-offset-4 group-hover:underline", FOCUS_OUTLINE)}>
                {product.name}
              </Link>
            </h3>
            {product.description ? <p className="mt-1 line-clamp-2 text-sm text-ink-muted">{product.description}</p> : null}
            <ProductPrice product={product} className="mt-2 text-lg" />
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

export function AboutSection({
  tone,
  toneStyle,
  about,
  layout,
  title = copy("landing.about.title"),
}: {
  about: NonNullable<LandingConfig["about"]>;
  layout: LandingMoodLayout;
  title?: string;
} & SectionToneProps) {
  return (
    <SectionShell id="about" title={title} layout={layout} tone={tone} toneStyle={toneStyle}>
      {about.imageUrl ? (
        <div className={layout.about}>
          <div className={cn("overflow-hidden bg-[color-mix(in_oklab,var(--brand-primary)_10%,var(--card))]", layout.aboutImage, layout.imageRadius)}>
            <LandingImage src={about.imageUrl} alt="" className="h-full w-full object-cover" />
          </div>
          <p className={cn("whitespace-pre-line text-ink", layout.aboutText)}>{about.text}</p>
        </div>
      ) : (
        <p className={cn("max-w-[62ch] whitespace-pre-line text-ink", layout.aboutText, layout.align === "center" && "mx-auto text-center")}>
          {about.text}
        </p>
      )}
    </SectionShell>
  );
}

export function HighlightsSection({
  tone,
  toneStyle,
  highlights,
  layout,
  title = copy("landing.highlights.title"),
}: {
  highlights: LandingConfig["highlights"];
  layout: LandingMoodLayout;
  title?: string;
} & SectionToneProps) {
  return (
    <SectionShell id="highlights" title={title} layout={layout} tone={tone} toneStyle={toneStyle}>
      <ul className={layout.highlights}>
        {highlights.map((item, index) => (
          <li key={index} className={layout.highlightItem}>
            <h3 className={layout.highlightTitle}>{item.title}</h3>
            {item.text ? <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{item.text}</p> : null}
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

export function TeamSection({
  slug,
  resources,
  profiles,
  layout,
  tone,
  toneStyle,
  id = "team",
  title = copy("landing.team.title"),
}: {
  /** Hito 23b: the detail pages reuse this grid under another heading ("Quién lo hace"). */
  id?: string;
  title?: string;
  slug: string;
  resources: Pick<PublicResourceDto, "id" | "name">[];
  profiles: Map<string, LandingConfig["teamProfiles"][number]>;
  layout: LandingMoodLayout;
} & SectionToneProps) {
  return (
    <SectionShell id={id} title={title} layout={layout} tone={tone} toneStyle={toneStyle}>
      {layout.teamStyle === "row" ? (
        <TeamRow slug={slug} resources={resources} profiles={profiles} centered={layout.align === "center"} />
      ) : (
      <ul className={layout.team}>
        {resources.map((resource) => {
          const profile = profiles.get(resource.id);
          return (
            <li key={resource.id} className={cn("group relative", layout.teamItem)}>
              <div
                className={cn(
                  "relative flex items-center justify-center overflow-hidden bg-[color-mix(in_oklab,var(--brand-primary)_14%,var(--card))]",
                  layout.teamPhoto,
                )}
              >
                <span aria-hidden="true" className="mood-heading text-3xl text-ink">
                  {initialsOf(resource.name)}
                </span>
                {profile?.photoUrl ? (
                  <LandingImage src={profile.photoUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
                ) : null}
              </div>
              <h3 className={layout.teamName}>
                {/* The whole card is the link (the ::after covers it); the name stays the accessible label. */}
                <Link
                  href={teamMemberHref(slug, resource.id)}
                  className={cn("after:absolute after:inset-0 group-hover:underline underline-offset-4", FOCUS_OUTLINE)}
                >
                  {resource.name}
                </Link>
              </h3>
              {profile?.role ? <p className="text-sm text-ink-muted">{profile.role}</p> : null}
            </li>
          );
        })}
      </ul>
      )}
    </SectionShell>
  );
}

/** Hito 24b: the team as a compact row (small portrait, name, role), for businesses that are not about faces. */
function TeamRow({
  slug,
  resources,
  profiles,
  centered,
}: {
  slug: string;
  resources: Pick<PublicResourceDto, "id" | "name">[];
  profiles: Map<string, LandingConfig["teamProfiles"][number]>;
  centered: boolean;
}) {
  return (
    <ul className={cn("flex flex-wrap gap-x-10 gap-y-6", centered && "justify-center")}>
      {resources.map((resource) => {
        const profile = profiles.get(resource.id);
        return (
          <li key={resource.id} className="group relative flex min-w-0 items-center gap-3">
            <div className="relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--brand-primary)_14%,var(--card))]">
              <span aria-hidden="true" className="mood-heading text-base text-ink">
                {initialsOf(resource.name)}
              </span>
              {profile?.photoUrl ? <LandingImage src={profile.photoUrl} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
            </div>
            <div className="min-w-0 text-left">
              <h3 className="text-base font-semibold text-ink">
                <Link href={teamMemberHref(slug, resource.id)} className={cn("after:absolute after:inset-0 group-hover:underline underline-offset-4", FOCUS_OUTLINE)}>
                  {resource.name}
                </Link>
              </h3>
              {profile?.role ? <p className="text-sm text-ink-muted">{profile.role}</p> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Up to 2 initials, shown behind the portrait (and instead of it when there is none). */
export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

export function GallerySection({
  tone,
  toneStyle,
  gallery,
  layout,
  title = copy("landing.gallery.title"),
}: {
  gallery: LandingConfig["gallery"];
  layout: LandingMoodLayout;
  title?: string;
} & SectionToneProps) {
  // 3+ photos: a mosaic with the first one twice as big; 1-2 photos: plain columns.
  const mosaic = gallery.length >= 3;
  return (
    <SectionShell id="gallery" title={title} layout={layout} tone={tone} toneStyle={toneStyle}>
      <ul
        className={cn(
          "grid gap-2.5",
          mosaic ? "auto-rows-[140px] grid-cols-2 md:auto-rows-[200px] md:grid-cols-4" : gallery.length === 2 ? "sm:grid-cols-2" : "",
        )}
      >
        {gallery.map((image, index) => (
          <li
            key={index}
            className={cn(
              "overflow-hidden bg-[color-mix(in_oklab,var(--brand-primary)_10%,var(--card))]",
              layout.imageRadius,
              mosaic ? (index === 0 ? "col-span-2 row-span-2" : "") : "aspect-[4/3]",
            )}
          >
            <LandingImage src={image.url} alt={image.alt} className="h-full w-full object-cover" />
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

export function TestimonialsSection({
  tone,
  toneStyle,
  testimonials,
  layout,
  title = copy("landing.testimonials.title"),
}: {
  testimonials: LandingConfig["testimonials"];
  layout: LandingMoodLayout;
  title?: string;
} & SectionToneProps) {
  if (layout.testimonials === "pull") {
    const [first, ...rest] = testimonials;
    return (
      <SectionShell id="testimonials" title={title} layout={layout} tone={tone} toneStyle={toneStyle}>
        {first ? (
          <figure className="mx-auto max-w-3xl text-center">
            <blockquote className="mood-heading text-3xl leading-snug text-ink lg:text-4xl">“{first.quote}”</blockquote>
            <figcaption className="mt-5 text-sm text-ink-muted">{first.author}</figcaption>
          </figure>
        ) : null}
        {rest.length > 0 ? (
          <ul className="mt-14 grid gap-10 text-center md:grid-cols-2">
            {rest.map((item, index) => (
              <li key={index}>
                <figure>
                  <blockquote className="mood-heading text-xl leading-snug text-ink">“{item.quote}”</blockquote>
                  <figcaption className="mt-3 text-sm text-ink-muted">{item.author}</figcaption>
                </figure>
              </li>
            ))}
          </ul>
        ) : null}
      </SectionShell>
    );
  }
  return (
    <SectionShell id="testimonials" title={title} layout={layout} tone={tone} toneStyle={toneStyle}>
      <ul className="grid gap-4 md:grid-cols-3">
        {testimonials.map((item, index) => (
          <li key={index}>
            <figure
              className="h-full rounded-[var(--radius)] border border-border bg-card p-6"
            >
              <blockquote className="text-base leading-relaxed text-ink">
                “{item.quote}”
              </blockquote>
              <figcaption className="mt-3 text-sm text-ink-muted">{item.author}</figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

const WEEKDAY_COPY: Record<Weekday, PortalCopyKey> = {
  mon: "landing.weekday.mon",
  tue: "landing.weekday.tue",
  wed: "landing.weekday.wed",
  thu: "landing.weekday.thu",
  fri: "landing.weekday.fri",
  sat: "landing.weekday.sat",
  sun: "landing.weekday.sun",
};

export function HoursSection({
  tone,
  toneStyle,
  businessHours,
  today,
  layout,
  title = copy("landing.hours.title"),
}: {
  businessHours: PublicBusinessHours;
  today: Weekday | null;
  layout: LandingMoodLayout;
  title?: string;
} & SectionToneProps) {
  const rows = getWeeklyHours(businessHours);
  return (
    <SectionShell id="hours" title={title} layout={layout} tone={tone} toneStyle={toneStyle}>
      <dl className={cn("w-full max-w-md", layout.align === "center" && "mx-auto")}>
        {rows.map((row) => {
          const isToday = row.weekday === today;
          return (
            <div key={row.weekday} className={cn("flex items-baseline justify-between gap-4 border-b border-border py-2.5", isToday && "font-semibold")}>
              <dt className="text-sm text-ink">
                {copy(WEEKDAY_COPY[row.weekday])}
                {isToday ? <span className="ml-2 text-xs font-medium text-ink-muted">{copy("landing.hours.today")}</span> : null}
              </dt>
              <dd className="mood-figure text-sm text-ink">
                {row.window ? `${row.window.open} – ${row.window.close}` : <span className="text-ink-muted">{copy("landing.hours.closed")}</span>}
              </dd>
            </div>
          );
        })}
      </dl>
    </SectionShell>
  );
}

export const SOCIAL_COPY: Record<LandingConfig["contact"]["social"][number]["network"], PortalCopyKey> = {
  instagram: "landing.social.instagram",
  facebook: "landing.social.facebook",
  tiktok: "landing.social.tiktok",
  web: "landing.social.web",
};

export function ContactSection({
  tone,
  toneStyle,
  contact,
  layout,
  title = copy("landing.contact.title"),
}: {
  contact: LandingConfig["contact"];
  layout: LandingMoodLayout;
  title?: string;
} & SectionToneProps) {
  const centered = layout.align === "center";
  return (
    <SectionShell id="contact" title={title} layout={layout} tone={tone} toneStyle={toneStyle}>
      <dl className={cn("grid gap-6 text-base text-ink sm:auto-cols-fr sm:grid-flow-col", centered && "text-center")}>
        {contact.address || contact.mapsUrl ? (
          <div>
            <dt className="text-sm text-ink-muted">{copy("landing.facts.address")}</dt>
            <dd className="mt-1">
              {contact.address ? <span className="block whitespace-pre-line">{contact.address}</span> : null}
              {contact.mapsUrl ? (
                <a href={contact.mapsUrl} target="_blank" rel="noopener noreferrer" className={cn("mt-1 inline-block", TEXT_LINK_CLASS)}>
                  {copy("landing.contact.directions")}
                </a>
              ) : null}
            </dd>
          </div>
        ) : null}
        {contact.phone ? (
          <div>
            <dt className="text-sm text-ink-muted">{copy("landing.contact.phone")}</dt>
            <dd className="mt-1">
              <a href={telHref(contact.phone)} className={TEXT_LINK_CLASS}>
                {contact.phone}
              </a>
            </dd>
          </div>
        ) : null}
        {contact.whatsapp ? (
          <div>
            <dt className="text-sm text-ink-muted">{copy("landing.contact.whatsapp")}</dt>
            <dd className="mt-1">
              <a href={whatsappHref(contact.whatsapp)} target="_blank" rel="noopener noreferrer" className={TEXT_LINK_CLASS}>
                {copy("landing.contact.whatsappAction")}
              </a>
            </dd>
          </div>
        ) : null}
        {contact.email ? (
          <div>
            <dt className="text-sm text-ink-muted">{copy("landing.contact.email")}</dt>
            <dd className="mt-1 min-w-0 break-words">
              <a href={`mailto:${contact.email}`} className={TEXT_LINK_CLASS}>
                {contact.email}
              </a>
            </dd>
          </div>
        ) : null}
      </dl>
      {contact.social.length > 0 ? (
        <ul className={cn("mt-6 flex flex-wrap gap-x-5 gap-y-2", centered && "justify-center")}>
          {contact.social.map((link, index) => (
            <li key={index}>
              <a href={link.url} target="_blank" rel="noopener noreferrer" className={TEXT_LINK_CLASS}>
                {copy(SOCIAL_COPY[link.network])}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </SectionShell>
  );
}

export function FaqSection({
  tone,
  toneStyle,
  faq,
  layout,
  title = copy("landing.faq.title"),
}: {
  faq: LandingConfig["faq"];
  layout: LandingMoodLayout;
  title?: string;
} & SectionToneProps) {
  return (
    <SectionShell id="faq" title={title} layout={layout} tone={tone} toneStyle={toneStyle}>
      <div className={cn(layout.align === "center" ? "mx-auto max-w-3xl" : "border-t border-border")}>
        {faq.map((item, index) => (
          <details key={index} className={cn("group", layout.faqItem)} open={index === 0}>
            <summary className={cn("flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold text-ink [&::-webkit-details-marker]:hidden", FOCUS_OUTLINE)}>
              {item.question}
              <span aria-hidden="true" className="text-xl leading-none font-normal text-ink-muted transition-transform duration-[var(--motion-duration-base,200ms)] group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="mt-2 max-w-[65ch] text-sm leading-relaxed whitespace-pre-line text-ink-muted">{item.answer}</p>
          </details>
        ))}
      </div>
    </SectionShell>
  );
}
