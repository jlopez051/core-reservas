import { buildSitemapXml, sitemapPaths } from "@/lib/landing-extras";
import { getPublicProducts, getPublicResources, getPublicServices, getPublicTenant } from "@/lib/public-api";
import { absoluteUrl } from "@/lib/site-url";
import type { LandingSectionId } from "@/types/public";

/**
 * `GET /{slug}/sitemap.xml` (Hito 24c, approved public route): the business's public pages for search engines
 * (landing, booking, own pages, services, and the team and product pages when those sections are shown). Lists only what the landing itself
 * links and the public API already returns. `404` without a published landing or without `PORTAL_BASE_URL`
 * (a sitemap needs absolute URLs; a wrong host is worse than none).
 */
export async function GET(_request: Request, { params }: RouteContext<"/[slug]/sitemap.xml">) {
  const { slug } = await params;
  const tenant = await getPublicTenant(slug);
  if (!tenant?.landing || absoluteUrl("/") === null) {
    return new Response(null, { status: 404 });
  }
  const [services, resources, products] = await Promise.all([getPublicServices(slug), getPublicResources(slug), getPublicProducts(slug)]);
  // People and products only when the business shows that section on its page.
  const shown = (id: LandingSectionId) => tenant.landing?.sections.some((section) => section.id === id && section.visible) ?? false;
  const paths = sitemapPaths(tenant.slug, tenant.landing, {
    serviceIds: (services ?? []).map((item) => item.id),
    resourceIds: shown("team") ? (resources ?? []).map((item) => item.id) : [],
    productIds: shown("products") ? (products ?? []).map((item) => item.id) : [],
  });
  const urls = paths.map((path) => absoluteUrl(path)).filter((url): url is string => url !== null);
  return new Response(buildSitemapXml(urls), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
