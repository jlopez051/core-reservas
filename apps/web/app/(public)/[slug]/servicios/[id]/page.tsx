import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ServiceDetailPage } from "@/components/public/landing/landing-detail";
import { buildDetailJsonLd, indexServiceDescriptions, serviceDescriptionOf, serviceHref } from "@/lib/landing";
import { copy } from "@/lib/public-copy";
import { getPublicProducts, getPublicResources, getPublicServices, getPublicTenant } from "@/lib/public-api";
import { shareImageHref } from "@/lib/landing-extras";
import { absoluteUrl } from "@/lib/site-url";

/**
 * `/{slug}/servicios/{id}` (Hito 23b): public page of one active service, linked from the landing.
 * `404` when the tenant has no PUBLISHED landing or the id is not one of its active services. Reads the same
 * public endpoints as the landing (`React.cache`, one fetch per request); no endpoint of its own.
 */
async function load(slug: string, id: string) {
  const tenant = await getPublicTenant(slug);
  if (!tenant?.landing) {
    return null;
  }
  const [services, resources, products] = await Promise.all([getPublicServices(slug), getPublicResources(slug), getPublicProducts(slug)]);
  if (services === null) {
    // A failed request is not "no such service": let the error page say so instead of a 404.
    throw new Error("Public services could not be loaded");
  }
  const service = services.find((item) => item.id === id);
  return service ? { tenant, landing: tenant.landing, services, resources: resources ?? [], products, service } : null;
}

export async function generateMetadata({ params }: PageProps<"/[slug]/servicios/[id]">): Promise<Metadata> {
  const { slug, id } = await params;
  const page = await load(slug, id);
  if (!page) {
    return {};
  }
  const title = copy("detail.meta.title", { pageName: page.service.name, tenantName: page.tenant.name });
  const description = serviceDescriptionOf(page.service, indexServiceDescriptions(page.landing)) ?? undefined;
  const image = page.service.imageUrl ?? page.tenant.coverImageUrl ?? absoluteUrl(shareImageHref(page.tenant.slug));
  const images = image ? [{ url: image }] : undefined;
  const canonical = absoluteUrl(serviceHref(page.tenant.slug, page.service.id));
  return {
    title,
    description,
    ...(canonical ? { alternates: { canonical } } : {}),
    openGraph: { title, description, type: "website", ...(images ? { images } : {}) },
  };
}

export default async function PublicServicePage({ params }: PageProps<"/[slug]/servicios/[id]">) {
  const { slug, id } = await params;
  const page = await load(slug, id);
  if (!page) {
    notFound();
  }
  const path = serviceHref(page.tenant.slug, page.service.id);
  const pageUrl = absoluteUrl(path);
  const homeUrl = absoluteUrl(`/${encodeURIComponent(page.tenant.slug)}`);
  const jsonLd = buildDetailJsonLd(page.tenant, { kind: "service", name: page.service.name, description: serviceDescriptionOf(page.service, indexServiceDescriptions(page.landing)), imageUrl: page.service.imageUrl }, pageUrl && homeUrl ? { homeUrl, pageUrl } : null);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <ServiceDetailPage {...page} />
    </>
  );
}
