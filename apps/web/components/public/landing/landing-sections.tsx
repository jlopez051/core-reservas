import Link from "next/link";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { FOCUS_OUTLINE, HOVER_TINT, PAGE_CONTAINER } from "@/components/public/styles";
import { copy, type PortalCopyKey } from "@/lib/public-copy";
import { formatServicePrice } from "@/lib/public-format";
import { bookingHref, getWeeklyHours, type WeeklyHoursRow } from "@/lib/landing";
import type {
  LandingConfig,
  PublicBusinessHours,
  PublicResourceDto,
  PublicServiceDto,
  Weekday,
} from "@/types/public";
import { LandingImage } from "./landing-image";
import type { LandingMoodLayout } from "./mood-layout";
import { SECTION_SPACING_STYLE } from "./styles";

/**
 * The sections of the per-tenant landing (Hito 20d, `docs/hitos/20d_landing_negocio_spec.md` §3). Server
 * Components (indexable HTML, zero client JS except `LandingImage`'s error fallback). Every tenant text
 * is rendered as React TEXT (never HTML); every colour comes from the portal tokens and every shape from
 * the Mood tokens. Words come from `lib/public-copy.ts`.
 *
 * Composition varies per Mood through `./mood-layout.ts#LANDING_MOOD_LAYOUTS` (hero placement, section
 * alignment, services as grid/list/tiles); headings and figures use the `.mood-heading`/`.mood-figure`
 * classes of `app/globals.css` (Hito 20a), so the Mood's own font family reaches the landing too.
 */

export const BOOK_LINK_CLASS = cn(buttonVariants({ size: "lg" }), "h-11 px-5 text-base font-semibold");

function SectionShell({
  id,
  title,
  layout,
  children,
}: {
  id: string;
  title: string;
  layout: LandingMoodLayout;
  children: React.ReactNode;
}) {
  const headingId = `landing-${id}-title`;
  return (
    <section aria-labelledby={headingId} style={SECTION_SPACING_STYLE} className="border-t border-border">
      <div className={cn(PAGE_CONTAINER, layout.section)}>
        <h2 id={headingId} className={cn("mood-heading text-ink", layout.sectionTitle)}>
          {title}
        </h2>
        <div className="mt-4">{children}</div>
      </div>
    </section>
  );
}

export function ServicesSection({
  slug,
  services,
  layout,
}: {
  slug: string;
  services: PublicServiceDto[] | null;
  layout: LandingMoodLayout;
}) {
  return (
    <SectionShell id="services" title={copy("landing.services.title")} layout={layout}>
      {services === null ? (
        <p className="text-sm text-ink-muted">
          {copy("landing.services.loadError")}{" "}
          <Link href={bookingHref(slug)} className={cn("font-semibold text-ink underline underline-offset-2", FOCUS_OUTLINE)}>
            {copy("landing.cta.book")}
          </Link>
        </p>
      ) : (
        <>
          <p className="text-sm text-ink-muted">{copy("step1.payNote")}</p>
          <ul className={cn("mt-3", layout.servicesList)}>
            {services.map((service) => {
              const price = formatServicePrice(service.price);
              return (
                <li key={service.id}>
                  <Link
                    href={bookingHref(slug, service.id)}
                    aria-label={copy("landing.cta.bookService.aria", { serviceName: service.name })}
                    className={cn(
                      "grid h-full min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 transition-colors",
                      layout.serviceItem,
                      HOVER_TINT,
                      FOCUS_OUTLINE,
                    )}
                  >
                    <span className="line-clamp-2 text-base font-semibold text-ink">{service.name}</span>
                    <span aria-hidden="true" data-cta className="row-span-2 text-sm font-semibold text-ink underline underline-offset-2">
                      {copy("landing.cta.book")}
                    </span>
                    <span className="mood-figure text-[13px] text-ink-muted">
                      {copy("service.durationMin", { durationMin: service.durationMin })}
                      {price ? ` · ${copy("service.price", { price })}` : ""}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </SectionShell>
  );
}

export function AboutSection({ about, layout }: { about: NonNullable<LandingConfig["about"]>; layout: LandingMoodLayout }) {
  return (
    <SectionShell id="about" title={copy("landing.about.title")} layout={layout}>
      <div className={cn("grid gap-6", about.imageUrl && "md:grid-cols-2 md:items-start")}>
        <p className="text-base leading-relaxed whitespace-pre-line text-ink">{about.text}</p>
        {about.imageUrl ? (
          <LandingImage src={about.imageUrl} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />
        ) : null}
      </div>
    </SectionShell>
  );
}

export function TeamSection({ resources, layout }: { resources: Pick<PublicResourceDto, "id" | "name">[]; layout: LandingMoodLayout }) {
  return (
    <SectionShell id="team" title={copy("landing.team.title")} layout={layout}>
      <ul className="flex flex-wrap gap-3">
        {resources.map((resource) => (
          <li key={resource.id} className="flex items-center gap-2.5 rounded-lg border border-border bg-surface py-2 pr-4 pl-2">
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_oklab,var(--brand-primary)_14%,var(--surface))] text-sm font-semibold text-ink"
            >
              {initialsOf(resource.name)}
            </span>
            <span className="text-sm font-medium text-ink">{resource.name}</span>
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

/** Up to 2 initials, for the decorative avatar of a `Resource` (no photo field exists). */
function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

export function GallerySection({ gallery, layout }: { gallery: LandingConfig["gallery"]; layout: LandingMoodLayout }) {
  return (
    <SectionShell id="gallery" title={copy("landing.gallery.title")} layout={layout}>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {gallery.map((image, index) => (
          <li key={index}>
            <LandingImage src={image.url} alt={image.alt} className="aspect-square w-full rounded-lg object-cover" />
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
  businessHours,
  today,
  layout,
}: {
  businessHours: PublicBusinessHours;
  today: Weekday | null;
  layout: LandingMoodLayout;
}) {
  const rows = getWeeklyHours(businessHours);
  return (
    <SectionShell id="hours" title={copy("landing.hours.title")} layout={layout}>
      <dl className="max-w-md divide-y divide-border rounded-lg border border-border bg-surface">
        {rows.map((row) => (
          <HoursRow key={row.weekday} row={row} isToday={row.weekday === today} />
        ))}
      </dl>
    </SectionShell>
  );
}

function HoursRow({ row, isToday }: { row: WeeklyHoursRow; isToday: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 px-4 py-2.5", isToday && "font-semibold")}>
      <dt className="text-sm text-ink">
        {copy(WEEKDAY_COPY[row.weekday])}
        {isToday ? <span className="ml-2 text-xs font-medium text-ink-muted">{copy("landing.hours.today")}</span> : null}
      </dt>
      <dd className="mood-figure text-sm text-ink">
        {row.window ? `${row.window.open} – ${row.window.close}` : <span className="text-ink-muted">{copy("landing.hours.closed")}</span>}
      </dd>
    </div>
  );
}

const SOCIAL_COPY: Record<LandingConfig["contact"]["social"][number]["network"], PortalCopyKey> = {
  instagram: "landing.social.instagram",
  facebook: "landing.social.facebook",
  tiktok: "landing.social.tiktok",
  web: "landing.social.web",
};

const TEXT_LINK_CLASS = cn("font-medium text-ink underline underline-offset-2", FOCUS_OUTLINE);

export function ContactSection({ contact, layout }: { contact: LandingConfig["contact"]; layout: LandingMoodLayout }) {
  return (
    <SectionShell id="contact" title={copy("landing.contact.title")} layout={layout}>
      <div className="grid gap-4 text-sm text-ink sm:grid-cols-2">
        {contact.address || contact.mapsUrl ? (
          <div>
            {contact.address ? <p className="whitespace-pre-line">{contact.address}</p> : null}
            {contact.mapsUrl ? (
              <a href={contact.mapsUrl} target="_blank" rel="noopener noreferrer" className={cn("mt-1 inline-block", TEXT_LINK_CLASS)}>
                {copy("landing.contact.directions")}
              </a>
            ) : null}
          </div>
        ) : null}
        {contact.phone || contact.email ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            {contact.phone ? (
              <>
                <dt className="text-ink-muted">{copy("landing.contact.phone")}</dt>
                <dd>
                  <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className={TEXT_LINK_CLASS}>
                    {contact.phone}
                  </a>
                </dd>
              </>
            ) : null}
            {contact.email ? (
              <>
                <dt className="text-ink-muted">{copy("landing.contact.email")}</dt>
                <dd className="min-w-0 break-words">
                  <a href={`mailto:${contact.email}`} className={TEXT_LINK_CLASS}>
                    {contact.email}
                  </a>
                </dd>
              </>
            ) : null}
          </dl>
        ) : null}
        {contact.social.length > 0 ? (
          <ul className="flex flex-wrap gap-x-4 gap-y-2 sm:col-span-2">
            {contact.social.map((link, index) => (
              <li key={index}>
                <a href={link.url} target="_blank" rel="noopener noreferrer" className={TEXT_LINK_CLASS}>
                  {copy(SOCIAL_COPY[link.network])}
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </SectionShell>
  );
}

export function FaqSection({ faq, layout }: { faq: LandingConfig["faq"]; layout: LandingMoodLayout }) {
  return (
    <SectionShell id="faq" title={copy("landing.faq.title")} layout={layout}>
      <div className="divide-y divide-border rounded-lg border border-border bg-surface">
        {faq.map((item, index) => (
          <details key={index} className="group px-4 py-3">
            <summary className={cn("cursor-pointer list-none text-base font-semibold text-ink", FOCUS_OUTLINE)}>
              {item.question}
            </summary>
            <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-ink-muted">{item.answer}</p>
          </details>
        ))}
      </div>
    </SectionShell>
  );
}
