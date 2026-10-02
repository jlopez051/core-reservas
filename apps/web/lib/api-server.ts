import { cookies } from "next/headers";
import type { ApiResponse, AuthenticatedOperator } from "@core-reservas/types";

/**
 * Server-only helpers for talking to `apps/api` directly (not through the
 * `next.config.ts` rewrite — that rewrite exists so the *browser* sees
 * same-origin requests; a server-to-server `fetch` from here has no
 * browser/cookie-jar involved, isn't subject to CORS, and must forward the
 * `Cookie` header by hand, since `fetch` never attaches it automatically
 * server-side).
 *
 * This module must only ever be imported from Server Components / Server
 * Actions / Route Handlers — never from a `"use client"` file — it uses
 * `next/headers` (`cookies()`), which throws if evaluated on the client.
 * The real `server-only` npm package (which turns that into a build-time
 * error instead of a runtime one) is intentionally NOT added here — it's
 * not on the Hito 6 approved dependency list (root CLAUDE.md section 4);
 * this file relies instead on `next/headers` itself rejecting client-side
 * use, plus the convention that only Server Components import it
 * (verified manually — see `docs/hitos/06_dashboard_skeleton.md`).
 */

const API_ORIGIN = process.env.API_ORIGIN ?? "http://localhost:4000";

/**
 * Fetches `GET /api/auth/me`, forwarding the incoming request's cookies.
 * Returns `null` on ANY failure (missing cookie, invalid/expired JWT,
 * network error) — the caller (`app/(dashboard)/layout.tsx`) treats `null`
 * as "not authenticated" and redirects to `/login`. This is the check that
 * catches a JWT that's expired/invalid despite the session cookie still
 * being present, which `proxy.ts` cannot detect (it only checks for the
 * cookie's presence, never verifies the JWT — see `proxy.ts`).
 */
export async function getCurrentOperator(): Promise<AuthenticatedOperator | null> {
  const cookieStore = await cookies();
  const res = await fetch(`${API_ORIGIN}/api/auth/me`, {
    headers: { cookie: cookieStore.toString() },
    cache: "no-store",
  });
  if (!res.ok) {
    return null;
  }
  const body = (await res.json()) as ApiResponse<AuthenticatedOperator>;
  return body.success ? body.data : null;
}

/** The subset of `Tenant` (see `prisma/schema.prisma`) the dashboard shell
 * needs for branding. Deliberately NOT importing `@prisma/client`'s
 * `Tenant` type into `apps/web` — this is a hand-picked, minimal DTO. */
export interface TenantBrandingInfo {
  id: string;
  name: string;
  /** `Tenant.slug` — the public portal lives at `{origin}/{slug}` (Hito 12, M3: the sidebar shows that link). */
  slug: string;
  primaryColor: string;
  secondaryColor: string;
  logoUrl: string | null;
  /** `Tenant.coverImageUrl` (https, set in Ajustes): the Panel cover's photo (Hito 21a). */
  coverImageUrl: string | null;
  /** Prisma `Json` column, hence `unknown`: the full `Tenant` row comes back
   * from this same endpoint, and `app/(dashboard)/layout.tsx` forwards this to
   * the Calendario, which validates it (`lib/calendar-range.ts#parseBusinessHours`). */
  businessHours: unknown;
  /** `Tenant.timezone` (IANA): the clock `businessHours` is expressed in (Hito 9 fix, `09h`). */
  timezone: string;
  /** Prisma `Json | null`, hence `unknown` — same rule as `businessHours`
   * above. `app/(dashboard)/layout.tsx` reads `configJson.mood` off this
   * (Hito 17a, `lib/mood.ts#parseMood`) to set `data-mood` on the dashboard
   * shell server-side, so the Mood is present in the very first HTML byte
   * (no flash-of-wrong-Mood, same discipline `getAccessibleBrandColors`
   * already applies to the brand color). */
  configJson: unknown;
}

/**
 * Fetches `GET /api/tenants/:id`, forwarding the incoming request's
 * cookies. Per `apps/api`'s RBAC (`tenant.controller.ts#getTenantById`),
 * an Operator may only ever read their OWN tenant — `tenantId` here must
 * be `getCurrentOperator()`'s `tenantId`. Returns `null` on any failure;
 * callers should fall back to the neutral default brand tokens already
 * defined in `app/globals.css`.
 */
export async function getTenantBranding(tenantId: string): Promise<TenantBrandingInfo | null> {
  const cookieStore = await cookies();
  const res = await fetch(`${API_ORIGIN}/api/tenants/${tenantId}`, {
    headers: { cookie: cookieStore.toString() },
    cache: "no-store",
  });
  if (!res.ok) {
    return null;
  }
  const body = (await res.json()) as ApiResponse<TenantBrandingInfo>;
  return body.success ? body.data : null;
}
