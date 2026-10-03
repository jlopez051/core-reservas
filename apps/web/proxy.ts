import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME } from "@core-reservas/types";

/**
 * Next.js 16 Proxy (`middleware.ts`'s replacement, see
 * https://nextjs.org/docs/app/api-reference/file-conventions/proxy).
 *
 * Deliberately checks only for the session cookie's PRESENCE, never its
 * signature — `JWT_SECRET` stays confined to `apps/api` and is never
 * shared with `apps/web` (approved decision, see Hito 6 brief). This is
 * only a fast, optimistic redirect for the common case (no cookie at
 * all); it does NOT catch an expired/tampered JWT with a still-present
 * cookie — that's caught by `app/(dashboard)/layout.tsx` (a Server
 * Component) calling `getCurrentOperator()`, which actually hits
 * `GET /api/auth/me` and only succeeds if `apps/api` verifies the JWT.
 */
export function proxy(request: NextRequest) {
  const hasSessionCookie = request.cookies.has(SESSION_COOKIE_NAME);

  if (!hasSessionCookie) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Hito 8, Fase 3 — ALLOWLIST, not a denylist (CTO memo,
     * `docs/hitos/cto-memo-hito8-fase3-frontend-location.md`, "Riesgo 1").
     *
     * Before Hito 8, `apps/web/app/` had exactly one surface —
     * `(dashboard)` — so "run on everything except /login, /api, and
     * static assets" was equivalent to "run on every dashboard route".
     * That equivalence broke the moment `app/(public)/[slug]/` was added:
     * an anonymous visit to `/{slug}` (the ENTIRE expected traffic of the
     * public booking portal — nobody arriving from a link shared by the
     * business has an `Operator` session cookie) used to fall through to
     * the old denylist's `!hasSessionCookie` branch and get redirected to
     * `/login`, a total functional break of the whole portal.
     *
     * The matcher below instead enumerates EXACTLY the root path segments
     * that exist under `apps/web/app/(dashboard)/` today. Anything not
     * listed here — including every tenant slug under `(public)/[slug]/`
     * — never even reaches this function, so `hasSessionCookie` is never
     * evaluated for it.
     *
     * MAINTENANCE RULE (see `apps/web/CLAUDE.md`): any new route added
     * under `(dashboard)/` MUST be added to this list in the SAME PR, or
     * it ships completely unprotected by this proxy (still covered by the
     * real guard, `app/(dashboard)/layout.tsx`'s `getCurrentOperator()`
     * check, but that only runs after a full render pass — this matcher
     * is the fast, cheap first line of defense).
     */
    "/",
    "/clients/:path*",
    "/finanzas/:path*",
    "/products/:path*",
    "/resources/:path*",
    "/services/:path*",
    "/settings/:path*",
    "/team/:path*",
  ],
};
