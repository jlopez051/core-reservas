import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetailPage } from "@/components/public/landing/landing-detail";
import { buildDetailJsonLd, productHref } from "@/lib/landing";
import { copy } from "@/lib/public-copy";
import { getPublicProducts, getPublicResources, getPublicServices, getPublicTenant } from "@/lib/public-api";
import { shareImageHref } from "@/lib/landing-extras";
import { absoluteUrl } from "@/lib/site-url";

/**
 * `/{slug}/productos/{id}` (Hito 23b): public page of one active product (photo, description, price), linked
 * from the landing's products section. A shop window only: no checkout. `404` when the tenant has no PUBLISHED
 * landing or the id is not one of its active products (`GET /api/public/tenants/:slug/products`).
 */
async function load(slug: string, id: string) {
  const tenant = await getPublicTenant(slug);
  if (!tenant?.landing) {
    return null;
  }
  const [services, resources, products] = await Promise.all([getPublicServices(slug), getPublicResources(slug), getPublicProducts(slug)]);
  if (products === null) {
    // A failed request is not "no such product": let the error page say so instead of a 404.
    throw new Error("Public products could not be loaded");
  }
  const product = products.find((item) => item.id === id);
  return product ? { tenant, landing: tenant.landing, services: services ?? [], resources: resources ?? [], products, product } : null;
}

export async function generateMetadata({ params }: PageProps<"/[slug]/productos/[id]">): Promise<Metadata> {
  const { slug, id } = await params;
  const page = await load(slug, id);
  if (!page) {
    return {};
  }
  const title = copy("detail.meta.title", { pageName: page.product.name, tenantName: page.tenant.name });
  const description = page.product.description ?? undefined;
  const image = page.product.imageUrl ?? page.tenant.coverImageUrl ?? absoluteUrl(shareImageHref(page.tenant.slug));
  const images = image ? [{ url: image }] : undefined;
  const canonical = absoluteUrl(productHref(page.tenant.slug, page.product.id));
  return {
    title,
    description,
    ...(canonical ? { alternates: { canonical } } : {}),
    openGraph: { title, description, type: "website", ...(images ? { images } : {}) },
  };
}

export default async function PublicProductPage({ params }: PageProps<"/[slug]/productos/[id]">) {
  const { slug, id } = await params;
  const page = await load(slug, id);
  if (!page) {
    notFound();
  }
  const pageUrl = absoluteUrl(productHref(page.tenant.slug, page.product.id));
  const homeUrl = absoluteUrl(`/${encodeURIComponent(page.tenant.slug)}`);
  const jsonLd = buildDetailJsonLd(
    page.tenant,
    { kind: "product", name: page.product.name, description: page.product.description, imageUrl: page.product.imageUrl },
    pageUrl && homeUrl ? { homeUrl, pageUrl } : null,
  );
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <ProductDetailPage {...page} />
    </>
  );
}
