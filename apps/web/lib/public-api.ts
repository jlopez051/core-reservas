import { cache } from "react";
import { parseMood } from "@/lib/mood";
import { toColor } from "@/lib/tenant-theme";
import type { ManagedBookingDto, PublicProductDto, PublicResourceDto, PublicServiceDto, PublicTenantDto } from "@/types/public";

/**
 * Server-only helper for `GET /api/public/tenants/:slug` (Hito 8, Fase 3).
 * Sibling of `lib/api-server.ts`, but simpler: the public endpoint needs no
 * `Cookie` forwarding (it is unauthenticated by design — no `Operator`
 * session concept exists on this surface, see `apps/api/CLAUDE.md`, Hito 8).
 * Still server-only (uses an absolute `API_ORIGIN` URL, not the browser-only
 * same-origin rewrite) so it can run inside `app/(public)/[slug]/layout.tsx`,
 * a Server Component, without an extra client round-trip before the first
 * paint (the page needs the tenant's brand colors before rendering anything).
 *
 * Deliberately does NOT import anything from `lib/api-server.ts` — that
 * file's `getCurrentOperator`/`getTenantBranding` are dashboard-only helpers
 * (see `eslint.config.mjs`'s import-boundary rule) and this module must stay
 * importable from `app/(public)/**` without tripping it.
 */

const API_ORIGIN = process.env.API_ORIGIN ?? "http://localhost:4000";

/**
 * Fetches `GET /api/public/tenants/:slug`. Returns `null` for BOTH "slug
 * doesn't exist" and "tenant deactivated" (the API itself never
 * distinguishes the two — see `resolve-public-tenant.ts`), so the caller
 * (`app/(public)/[slug]/layout.tsx`) can call `notFound()` uniformly.
 */
export const getPublicTenant = cache(async (slug: string): Promise<PublicTenantDto | null> => {
  const tenant = await getPublicData<PublicTenantDto>(`/api/public/tenants/${encodeURIComponent(slug)}`);
  // Hito 20a: never trust the wire value as a `Mood` (an older API omits it) - same narrowing as the dashboard.
  // Hito 20d: same for `landing` (an older API omits it): absent = no published landing.
  return tenant
    ? {
        ...tenant,
        mood: parseMood({ mood: tenant.mood }),
        landing: tenant.landing ?? null,
        siteBackground: toColor(tenant.siteBackground),
        // Hito 25a: an older API omits it (no closures).
        closures: Array.isArray(tenant.closures) ? tenant.closures : [],
        // WhatsApp fase 1: an older API omits it (no WhatsApp notices).
        whatsappNotices: tenant.whatsappNotices === true,
      }
    : null;
});

/**
 * Hito 20d — the landing page (`app/(public)/[slug]/page.tsx`) renders services and the team
 * SERVER-side (indexable HTML, no client round-trip), through the same 2 already-public endpoints the
 * booking funnel calls from the browser. `null` on any failure: the landing then omits that section
 * instead of claiming the business has none.
 */
export const getPublicServices = cache(async (slug: string): Promise<PublicServiceDto[] | null> => {
  const services = await getPublicData<PublicServiceDto[]>(`/api/public/tenants/${encodeURIComponent(slug)}/services`).catch(() => null);
  // Hito 23b: an older API omits `description`/`imageUrl`; normalize to `null` so callers can trust the type.
  return services?.map((service) => ({ ...service, description: service.description ?? null, imageUrl: service.imageUrl ?? null })) ?? null;
});

/** Hito 23b — the landing's products section and product pages. `null` on any failure (section omitted). */
export const getPublicProducts = cache(async (slug: string): Promise<PublicProductDto[] | null> => {
  return getPublicData<PublicProductDto[]>(`/api/public/tenants/${encodeURIComponent(slug)}/products`).catch(() => null);
});

export const getPublicResources = cache(async (slug: string): Promise<PublicResourceDto[] | null> => {
  return getPublicData<PublicResourceDto[]>(`/api/public/tenants/${encodeURIComponent(slug)}/resources`).catch(() => null);
});

/**
 * Hito 22a — `GET /api/public/bookings/:token`, the customer's booking link. `null` for any non-2xx
 * (the API answers the same 404 for an invalid, expired or unknown token) and for a network failure: the
 * page then shows "este enlace no funciona" instead of an error screen. Never cached; the token is never logged.
 */
export async function getManagedBooking(token: string): Promise<ManagedBookingDto | null> {
  return getPublicData<ManagedBookingDto>(`/api/public/bookings/${encodeURIComponent(token)}`).catch(() => null);
}

/**
 * `null` for a non-2xx response; a network failure THROWS (for the tenant itself that must stay an error
 * page, never a misleading 404). `cache()` (above) dedupes the layout, `generateMetadata` and the page
 * asking for the same slug in ONE request.
 */
async function getPublicData<T>(path: string): Promise<T | null> {
  const res = await fetch(`${API_ORIGIN}${path}`, { cache: "no-store" });
  if (!res.ok) {
    return null;
  }
  const body = (await res.json()) as { success: boolean; data?: T };
  return body.success && body.data !== undefined ? body.data : null;
}
