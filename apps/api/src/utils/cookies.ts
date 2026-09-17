import type { Request, Response } from "express";
import { SESSION_COOKIE_NAME } from "@core-reservas/types";

/**
 * Minimal cookie helpers for the Operator session cookie (Hito 5).
 *
 * Deliberately hand-rolled instead of adding the `cookie-parser` dependency:
 * the only cookie this API ever sets or reads is the single session JWT, so
 * a full cookie-parsing library would be an unapproved dependency for very
 * little gain (see root CLAUDE.md section 4 — dependency changes require
 * explicit approval; only `jsonwebtoken`/`bcrypt`/`cors` were approved for
 * this hito). Documented as a deliberate choice in `docs/hitos/05_auth_rbac.md`.
 *
 * `SESSION_COOKIE_NAME` moved to `@core-reservas/types` in Hito 6 so
 * `apps/web/proxy.ts` can check for the cookie's *presence* (never its
 * signature — `JWT_SECRET` stays confined to `apps/api`) without
 * duplicating the string literal. Re-exported here so every existing
 * `apps/api` import site (`middleware/authenticate.ts`, etc.) keeps working
 * unchanged.
 */
export { SESSION_COOKIE_NAME };

const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000;

/**
 * Reads the raw `Cookie` request header (if any) and returns the value of
 * {@link SESSION_COOKIE_NAME}, or `undefined` if absent.
 */
export function readSessionCookie(req: Request): string | undefined {
  const header = req.headers.cookie;
  if (typeof header !== "string" || header.length === 0) {
    return undefined;
  }

  for (const pair of header.split(";")) {
    const separatorIndex = pair.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }
    const name = pair.slice(0, separatorIndex).trim();
    if (name === SESSION_COOKIE_NAME) {
      return decodeURIComponent(pair.slice(separatorIndex + 1).trim());
    }
  }
  return undefined;
}

/**
 * Sets the `httpOnly` session cookie carrying the signed JWT. `Secure` is
 * only added when `NODE_ENV=production` (plain HTTP local dev otherwise
 * couldn't set/read a `Secure` cookie). `SameSite=Lax` per the approved
 * Hito 5 session design (no cross-site requirement for this dashboard).
 */
export function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: EIGHT_HOURS_MS,
    path: "/",
  });
}

/** Clears the session cookie (logout). */
export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}
