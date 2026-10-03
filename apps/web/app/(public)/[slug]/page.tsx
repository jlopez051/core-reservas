import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookingFunnel } from "@/components/public/booking-funnel";
import { LandingPage } from "@/components/public/landing/landing-page";
import { getPublicProducts, getPublicResources, getPublicServices, getPublicTenant } from "@/lib/public-api";
import { shareImageHref } from "@/lib/landing-extras";
import { absoluteUrl } from "@/lib/site-url";

/**
 * `/{slug}` (Hito 20d, `docs/hitos/20d_landing_negocio_spec.md` §2): the tenant's landing page when it has
 * PUBLISHED one, otherwise the booking funnel exactly as before this hito (a tenant without a landing sees
 * no change). The funnel always lives at `/{slug}/reservar` too, which is where the landing's CTAs go.
 *
 * The tenant comes from the same `getPublicTenant()` call as the layout (`React.cache`, one fetch per request).
 */
export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const tenant = await getPublicTenant(slug);
  if (!tenant?.landing) {
    return {};
  }
  const description = tenant.landing.seo.description ?? tenant.landing.hero.subheadline ?? undefined;
  const image = tenant.coverImageUrl ?? tenant.landing.gallery[0]?.url ?? absoluteUrl(shareImageHref(tenant.slug));
  const canonical = absoluteUrl(`/${encodeURIComponent(tenant.slug)}`);
  return {
    title: tenant.name,
    description,
    ...(canonical ? { alternates: { canonical } } : {}),
    openGraph: {
      title: tenant.name,
      description,
      type: "website",
      ...(image ? { images: [{ url: image }] } : {}),
    },
  };
}

export default async function PublicTenantHomePage({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  const tenant = await getPublicTenant(slug);
  if (!tenant) {
    notFound();
  }

  if (!tenant.landing) {
    return <BookingFunnel initialServiceId={null} />;
  }

  const [services, resources, products] = await Promise.all([getPublicServices(slug), getPublicResources(slug), getPublicProducts(slug)]);
  return <LandingPage tenant={tenant} landing={tenant.landing} data={{ services, resources, products, bookableResources: resources }} />;
}
