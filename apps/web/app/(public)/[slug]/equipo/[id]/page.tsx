import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TeamMemberDetailPage } from "@/components/public/landing/landing-detail";
import { buildDetailJsonLd, indexTeamProfiles, teamMemberHref } from "@/lib/landing";
import { copy } from "@/lib/public-copy";
import { getPublicProducts, getPublicResources, getPublicServices, getPublicTenant } from "@/lib/public-api";
import { shareImageHref } from "@/lib/landing-extras";
import { absoluteUrl } from "@/lib/site-url";

/**
 * `/{slug}/equipo/{id}` (Hito 23b): public page of one active resource (role, photo and bio from the landing
 * editor, the services it offers and its own hours), linked from the landing's team section. `404` when the
 * tenant has no PUBLISHED landing or the id is not one of its active resources. No endpoint of its own.
 */
async function load(slug: string, id: string) {
  const tenant = await getPublicTenant(slug);
  if (!tenant?.landing) {
    return null;
  }
  const [services, resources, products] = await Promise.all([getPublicServices(slug), getPublicResources(slug), getPublicProducts(slug)]);
  if (resources === null) {
    // A failed request is not "no such person": let the error page say so instead of a 404.
    throw new Error("Public resources could not be loaded");
  }
  const resource = resources.find((item) => item.id === id);
  return resource ? { tenant, landing: tenant.landing, services: services ?? [], resources, products, resource } : null;
}

export async function generateMetadata({ params }: PageProps<"/[slug]/equipo/[id]">): Promise<Metadata> {
  const { slug, id } = await params;
  const page = await load(slug, id);
  if (!page) {
    return {};
  }
  const title = copy("detail.meta.title", { pageName: page.resource.name, tenantName: page.tenant.name });
  const profile = indexTeamProfiles(page.landing).get(page.resource.id);
  const description = profile?.bio ?? profile?.role ?? undefined;
  const image = profile?.photoUrl ?? page.tenant.coverImageUrl ?? absoluteUrl(shareImageHref(page.tenant.slug));
  const images = image ? [{ url: image }] : undefined;
  const canonical = absoluteUrl(teamMemberHref(page.tenant.slug, page.resource.id));
  return {
    title,
    description,
    ...(canonical ? { alternates: { canonical } } : {}),
    openGraph: { title, description, type: "profile", ...(images ? { images } : {}) },
  };
}

export default async function PublicTeamMemberPage({ params }: PageProps<"/[slug]/equipo/[id]">) {
  const { slug, id } = await params;
  const page = await load(slug, id);
  if (!page) {
    notFound();
  }
  const profile = indexTeamProfiles(page.landing).get(page.resource.id);
  const path = teamMemberHref(page.tenant.slug, page.resource.id);
  const pageUrl = absoluteUrl(path);
  const homeUrl = absoluteUrl(`/${encodeURIComponent(page.tenant.slug)}`);
  const jsonLd = buildDetailJsonLd(page.tenant, { kind: "person", name: page.resource.name, role: profile?.role ?? null, bio: profile?.bio ?? null, imageUrl: profile?.photoUrl ?? null }, pageUrl && homeUrl ? { homeUrl, pageUrl } : null);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <TeamMemberDetailPage {...page} />
    </>
  );
}
