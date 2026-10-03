import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetailPage } from "@/components/public/landing/landing-detail";
import { copy } from "@/lib/public-copy";
import { getPublicProducts, getPublicResources, getPublicServices, getPublicTenant } from "@/lib/public-api";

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
  const images = page.product.imageUrl ? [{ url: page.product.imageUrl }] : undefined;
  return { title, description, openGraph: { title, description, type: "website", ...(images ? { images } : {}) } };
}

export default async function PublicProductPage({ params }: PageProps<"/[slug]/productos/[id]">) {
  const { slug, id } = await params;
  const page = await load(slug, id);
  if (!page) {
    notFound();
  }
  return <ProductDetailPage {...page} />;
}
