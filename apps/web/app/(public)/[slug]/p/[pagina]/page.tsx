import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OwnPageDetail } from "@/components/public/landing/landing-detail";
import { findOwnPage, ownPageHref, pageSummary, shareImageHref } from "@/lib/landing-extras";
import { copy } from "@/lib/public-copy";
import { getPublicProducts, getPublicResources, getPublicServices, getPublicTenant } from "@/lib/public-api";
import { absoluteUrl } from "@/lib/site-url";

/**
 * `/{slug}/p/{pagina}` (Hito 24c): one of the business's own pages (`landing.pages`, up to 3). `404` when the
 * tenant has no PUBLISHED landing or no page at that address. Same public reads as the landing (`React.cache`).
 */
async function load(slug: string, pageSlug: string) {
  const tenant = await getPublicTenant(slug);
  const page = tenant?.landing ? findOwnPage(tenant.landing, pageSlug) : null;
  if (!tenant?.landing || !page) {
    return null;
  }
  const [services, resources, products] = await Promise.all([getPublicServices(slug), getPublicResources(slug), getPublicProducts(slug)]);
  return { tenant, landing: tenant.landing, services: services ?? [], resources: resources ?? [], products, page };
}

export async function generateMetadata({ params }: PageProps<"/[slug]/p/[pagina]">): Promise<Metadata> {
  const { slug, pagina } = await params;
  const data = await load(slug, pagina);
  if (!data) {
    return {};
  }
  const title = copy("detail.meta.title", { pageName: data.page.title, tenantName: data.tenant.name });
  const description = pageSummary(data.page.body) ?? undefined;
  const canonical = absoluteUrl(ownPageHref(data.tenant.slug, data.page.slug));
  const image = data.tenant.coverImageUrl ?? absoluteUrl(shareImageHref(data.tenant.slug));
  return {
    title,
    description,
    ...(canonical ? { alternates: { canonical } } : {}),
    openGraph: { title, description, type: "website", ...(image ? { images: [{ url: image }] } : {}) },
  };
}

export default async function OwnPage({ params }: PageProps<"/[slug]/p/[pagina]">) {
  const { slug, pagina } = await params;
  const data = await load(slug, pagina);
  if (!data) {
    notFound();
  }
  return <OwnPageDetail {...data} />;
}
