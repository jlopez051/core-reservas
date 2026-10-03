import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { FOCUS_OUTLINE } from "@/components/public/styles";
import { copy } from "@/lib/public-copy";
import {
  bookingHref,
  getRenderableSections,
  getTenantWeekday,
  indexServiceDescriptions,
  indexTeamProfiles,
  providersOf,
  serviceDescriptionOf,
  servicesOf,
  type LandingData,
} from "@/lib/landing";
import { parsePageBody } from "@/lib/landing-extras";
import type { LandingConfig, LandingPageEntry, PublicProductDto, PublicResourceDto, PublicServiceDto, PublicTenantDto } from "@/types/public";
import { bookLabel } from "@/lib/landing-wording";
import { AnnouncementBar, LandingFooter, LandingNav, MobileBookBar } from "./landing-chrome";
import { LandingImage } from "./landing-image";
import {
  BOOK_LINK_CLASS,
  HoursSection,
  initialsOf,
  ProductMedia,
  ProductPrice,
  ProductsSection,
  ServicePrice,
  ServicesSection,
  TeamSection,
} from "./landing-sections";
import { LANDING_CONTAINER, resolveLandingLayout, type LandingMoodLayout } from "./mood-layout";

/**
 * Public detail pages of the landing (Hito 23b): one service (`/{slug}/servicios/{id}`) and one member of
 * the team (`/{slug}/equipo/{id}`). Same frame and Mood composition as the landing; the lists below the
 * header reuse the landing's own sections, so a detail page never drifts from the page it comes from.
 *
 * Only reachable when the tenant has PUBLISHED a landing (the route returns `404` otherwise): the content
 * written in the editor (descriptions, roles, photos, bios) only exists there.
 */

interface DetailProps {
  tenant: PublicTenantDto;
  landing: LandingConfig;
  services: PublicServiceDto[];
  resources: PublicResourceDto[];
  /** `null` = not loaded (the navigation then omits "Productos"). */
  products: PublicProductDto[] | null;
  now?: Date;
}

export function ServiceDetailPage({ service, ...props }: DetailProps & { service: PublicServiceDto }) {
  const { tenant, landing, services, resources } = props;
  const layout = resolveLandingLayout(tenant.mood, landing.design);
  const descriptions = indexServiceDescriptions(landing);
  const profiles = indexTeamProfiles(landing);
  const providers = providersOf(service.id, resources);
  const others = services.filter((item) => item.id !== service.id);
  const description = serviceDescriptionOf(service, descriptions);

  return (
    <DetailFrame {...props} layout={layout} bookHref={bookingHref(tenant.slug, service.id)} bookLabel={copy("detail.service.book")}>
      <DetailHeader
        tenant={tenant}
        layout={layout}
        title={service.name}
        text={description}
        portrait={
          service.imageUrl ? (
            <div className={cn("relative aspect-[4/3] w-full overflow-hidden bg-card", layout.imageRadius)}>
              <LandingImage src={service.imageUrl} alt="" eager className="absolute inset-0 h-full w-full object-cover" />
            </div>
          ) : undefined
        }
        facts={
          <>
            <Fact label={copy("detail.duration")}>{copy("service.durationMin", { durationMin: service.durationMin })}</Fact>
            <Fact label={copy("detail.price")}>
              <ServicePrice service={service} />
            </Fact>
          </>
        }
        cta={
          <Link href={bookingHref(tenant.slug, service.id)} className={BOOK_LINK_CLASS}>
            {copy("detail.service.book")}
          </Link>
        }
      />
      {providers.length > 0 ? (
        <TeamSection
          id="providers"
          title={copy("detail.service.providers")}
          slug={tenant.slug}
          resources={providers}
          profiles={profiles}
          layout={layout}
        />
      ) : null}
      {others.length > 0 ? (
        <ServicesSection
          id="other-services"
          title={copy("detail.service.others")}
          slug={tenant.slug}
          services={others}
          descriptions={descriptions}
          layout={layout}
        />
      ) : null}
    </DetailFrame>
  );
}

export function TeamMemberDetailPage({ resource, ...props }: DetailProps & { resource: PublicResourceDto }) {
  const { tenant, landing, services, resources, now = new Date() } = props;
  const layout = resolveLandingLayout(tenant.mood, landing.design);
  const descriptions = indexServiceDescriptions(landing);
  const profiles = indexTeamProfiles(landing);
  const profile = profiles.get(resource.id);
  const offered = servicesOf(resource, services);
  const others = resources.filter((item) => item.id !== resource.id);
  // With a single service the booking can start on it; otherwise the visitor picks one first.
  const bookHref = bookingHref(tenant.slug, offered.length === 1 ? offered[0]?.id : undefined);

  return (
    <DetailFrame {...props} layout={layout} bookHref={bookHref} bookLabel={bookLabel(landing)}>
      <DetailHeader
        tenant={tenant}
        layout={layout}
        title={resource.name}
        subtitle={profile?.role ?? null}
        text={profile?.bio ?? null}
        portrait={
          <div
            className={cn(
              "relative flex aspect-[4/5] w-full items-center justify-center overflow-hidden bg-[color-mix(in_oklab,var(--brand-primary)_14%,var(--card))]",
              layout.imageRadius,
            )}
          >
            <span aria-hidden="true" className="mood-heading text-6xl text-ink">
              {initialsOf(resource.name)}
            </span>
            {profile?.photoUrl ? (
              <LandingImage src={profile.photoUrl} alt="" eager className="absolute inset-0 h-full w-full object-cover" />
            ) : null}
          </div>
        }
        cta={
          <Link href={bookHref} className={BOOK_LINK_CLASS}>
            {bookLabel(landing)}
          </Link>
        }
      />
      {offered.length > 0 ? (
        <ServicesSection
          id="member-services"
          title={copy("detail.team.services")}
          slug={tenant.slug}
          services={offered}
          descriptions={descriptions}
          layout={layout}
        />
      ) : null}
      <HoursSection businessHours={resource.workingHours ?? tenant.businessHours} today={getTenantWeekday(tenant.timezone, now)} layout={layout} />
      {others.length > 0 ? (
        <TeamSection id="other-members" title={copy("detail.team.others")} slug={tenant.slug} resources={others} profiles={profiles} layout={layout} />
      ) : null}
    </DetailFrame>
  );
}

export function ProductDetailPage({ product, ...props }: DetailProps & { product: PublicProductDto }) {
  const { tenant, landing, products } = props;
  const layout = resolveLandingLayout(tenant.mood, landing.design);
  const others = (products ?? []).filter((item) => item.id !== product.id);

  return (
    <DetailFrame {...props} layout={layout} bookHref={bookingHref(tenant.slug)} bookLabel={bookLabel(landing)}>
      <DetailHeader
        tenant={tenant}
        layout={layout}
        title={product.name}
        text={product.description}
        portrait={<ProductMedia product={product} eager className={cn("aspect-square w-full", layout.imageRadius)} />}
        facts={
          <Fact label={copy("detail.price")}>
            <ProductPrice product={product} />
          </Fact>
        }
        cta={<p className="text-base text-ink-muted">{copy("detail.product.note")}</p>}
      />
      {others.length > 0 ? (
        <ProductsSection id="other-products" title={copy("detail.product.others")} slug={tenant.slug} products={others} layout={layout} />
      ) : null}
    </DetailFrame>
  );
}

/**
 * `/{slug}/p/{page}` (Hito 24c): a page the business wrote itself (gift vouchers, how to get here, policies...).
 * Plain text turned into blocks by `lib/landing-extras.ts#parsePageBody`; every string is rendered escaped.
 */
export function OwnPageDetail({ page, ...props }: DetailProps & { page: LandingPageEntry }) {
  const { tenant, landing } = props;
  const layout = resolveLandingLayout(tenant.mood, landing.design);
  const centered = layout.align === "center";
  const label = bookLabel(landing);
  return (
    <DetailFrame {...props} layout={layout} bookHref={bookingHref(tenant.slug)} bookLabel={label}>
      <div className={LANDING_CONTAINER}>
        <article className="mx-auto max-w-[68ch] pt-6 pb-16 lg:pb-24">
          <div className={cn(centered && "text-center")}>
            <Link href={`/${encodeURIComponent(tenant.slug)}`} className={cn("text-sm text-ink-muted underline underline-offset-4 hover:text-ink", FOCUS_OUTLINE)}>
              {copy("detail.back", { tenantName: tenant.name })}
            </Link>
            <h1 className="mood-heading mt-8 text-4xl leading-[1.05] tracking-[-0.02em] break-words text-ink sm:text-5xl lg:mt-12 lg:text-6xl">{page.title}</h1>
          </div>
          <div className="mt-10 text-lg leading-relaxed text-ink">
            {parsePageBody(page.body).map((block, index) =>
              block.kind === "heading" ? (
                <h2 key={index} className="mood-heading mt-10 mb-3 text-2xl leading-snug text-ink first:mt-0">
                  {block.text}
                </h2>
              ) : block.kind === "list" ? (
                <ul key={index} className="mt-4 list-disc space-y-1.5 pl-6 marker:text-ink-muted first:mt-0">
                  {block.items.map((item, itemIndex) => (
                    <li key={itemIndex}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p key={index} className="mt-4 whitespace-pre-line first:mt-0">
                  {block.text}
                </p>
              ),
            )}
          </div>
          <div className={cn("mt-12 flex", centered && "justify-center")}>
            <Link href={bookingHref(tenant.slug)} className={BOOK_LINK_CLASS}>
              {label}
            </Link>
          </div>
        </article>
      </div>
    </DetailFrame>
  );
}

function DetailFrame({
  tenant,
  landing,
  services,
  resources,
  products,
  layout,
  bookHref,
  bookLabel: label,
  children,
}: DetailProps & { layout: LandingMoodLayout; bookHref: string; bookLabel: string; children: ReactNode }) {
  const data: LandingData = { services, resources, products };
  return (
    <>
      <div className="bg-surface pb-24 sm:pb-0">
        <AnnouncementBar tenant={tenant} landing={landing} />
        <LandingNav tenant={tenant} landing={landing} sections={getRenderableSections(landing, data)} layout={layout} sticky />
        <main>{children}</main>
        <LandingFooter tenant={tenant} landing={landing} layout={layout} />
      </div>
      <MobileBookBar href={bookHref} label={label} whatsapp={landing.contact.whatsapp} tenantName={tenant.name} />
    </>
  );
}

function DetailHeader({
  tenant,
  layout,
  title,
  subtitle = null,
  text,
  facts,
  portrait,
  cta,
}: {
  tenant: PublicTenantDto;
  layout: LandingMoodLayout;
  title: string;
  subtitle?: string | null;
  text: string | null;
  facts?: ReactNode;
  portrait?: ReactNode;
  cta: ReactNode;
}) {
  const centered = layout.align === "center" && !portrait;
  return (
    <div className={LANDING_CONTAINER}>
      <div className={cn("pt-6", centered && "text-center")}>
        <Link href={`/${encodeURIComponent(tenant.slug)}`} className={cn("text-sm text-ink-muted underline underline-offset-4 hover:text-ink", FOCUS_OUTLINE)}>
          {copy("detail.back", { tenantName: tenant.name })}
        </Link>
      </div>
      <div className={cn("grid items-center gap-8 pt-8 pb-4 lg:gap-14 lg:pt-12", portrait && "md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]")}>
        {portrait ? <div className="mx-auto w-full max-w-sm md:max-w-none">{portrait}</div> : null}
        <div className={cn(centered && "mx-auto max-w-3xl text-center", !portrait && !centered && "max-w-3xl")}>
          <h1 className="mood-heading text-5xl leading-[1.02] tracking-[-0.02em] break-words text-ink lg:text-6xl">{title}</h1>
          {subtitle ? <p className="mt-3 text-xl text-ink-muted">{subtitle}</p> : null}
          {text ? <p className="mt-6 max-w-[65ch] text-lg leading-relaxed whitespace-pre-line text-ink">{text}</p> : null}
          {facts ? <dl className={cn("mt-8 flex flex-wrap gap-x-10 gap-y-4", centered && "justify-center")}>{facts}</dl> : null}
          <div className={cn("mt-8 flex flex-wrap gap-3", centered && "justify-center")}>{cta}</div>
        </div>
      </div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="mood-figure mt-0.5 text-2xl text-ink">{children}</dd>
    </div>
  );
}
