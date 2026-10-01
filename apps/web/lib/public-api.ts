import { parseMood } from "@/lib/mood";
import type { PublicTenantDto } from "@/types/public";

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
export async function getPublicTenant(slug: string): Promise<PublicTenantDto | null> {
  const res = await fetch(`${API_ORIGIN}/api/public/tenants/${encodeURIComponent(slug)}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    return null;
  }
  const body = (await res.json()) as { success: boolean; data?: PublicTenantDto };
  if (!body.success || !body.data) {
    return null;
  }
  // Hito 20a: never trust the wire value as a `Mood` (an older API omits it) - same narrowing as the dashboard.
  return { ...body.data, mood: parseMood({ mood: body.data.mood }) };
}
