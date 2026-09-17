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
     * Run on every request EXCEPT:
     * - /login (public — would otherwise redirect-loop)
     * - /api (proxied to apps/api via next.config.ts rewrites — that
     *   traffic carries its own auth handling server-side)
     * - Next.js internals and static assets
     */
    "/((?!login|api|_next/static|_next/image|favicon.ico|.*\\.svg$|.*\\.png$|.*\\.ico$).*)",
  ],
};
