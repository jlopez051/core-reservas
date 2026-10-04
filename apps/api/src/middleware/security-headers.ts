import type { NextFunction, Request, Response } from "express";

/**
 * Security response headers for every API response (Hito 26a, gate 4.3
 * approved by the founder on 2026-10-04). Hand-rolled instead of `helmet`
 * to avoid a new dependency (gate 4.2): the API only returns JSON, so a short
 * fixed set is enough.
 *
 * - `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`: a
 *   JSON response must never be rendered as a document or framed.
 * - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` (old browsers),
 *   `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-site`.
 * - `Strict-Transport-Security` only when `production` is true (HTTPS
 *   deployments); sending it over plain-HTTP local dev would be meaningless.
 * - Removes Express's `X-Powered-By`.
 *
 * @param production - Whether to add HSTS (pass `NODE_ENV === "production"`).
 */
export function securityHeaders(production: boolean) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    res.removeHeader("X-Powered-By");
    res.set({
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Cross-Origin-Resource-Policy": "same-site",
    });
    if (production) {
      res.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    next();
  };
}
