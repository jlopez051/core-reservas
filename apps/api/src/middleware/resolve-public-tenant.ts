import type { NextFunction, Request, Response } from "express";
import type { Tenant } from "@prisma/client";
import { tenantRepository } from "../repositories/tenant.repository";
import { NotFoundError, ValidationError } from "../errors/domain-error";

/**
 * Express middleware for the public booking portal (Hito 8, Fase 1) —
 * resolves the `:slug` path param to a `Tenant` via
 * `tenantRepository.findBySlug` (the SAME repository method already used
 * elsewhere in the system, reused as-is, no changes) and, on success,
 * populates `req.publicTenant` (see the `Express.Request` augmentation in
 * `types/express.d.ts`) for downstream public route handlers.
 *
 * Unknown slug OR an existing-but-deactivated tenant (`isActive === false`)
 * both map to the exact SAME generic `404 NotFoundError` — deliberately
 * never distinguishing "tenant doesn't exist" from "tenant was
 * deactivated" in the response, the same "don't leak entity existence"
 * pattern already used elsewhere (e.g. `tenant.controller.ts#getTenantById`
 * for cross-tenant reads).
 *
 * Express 5 forwards a rejected promise from an async middleware to the
 * global error handler automatically (see `middleware/error-handler.ts`),
 * so a plain `throw` here is enough — same style already used by the async
 * controllers (e.g. `tenant.controller.ts`), no manual try/catch needed.
 *
 * This is a PUBLIC, unauthenticated route middleware: it never reads or
 * sets the Operator session field on the request. `req.publicTenant` is a
 * distinct field populated only for anonymous end-user requests to
 * `/api/public/*` and must never be conflated with an authenticated
 * Operator session — see the `types/express.d.ts` comment next to both
 * fields for the same rule.
 */
export async function resolvePublicTenant(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const { slug } = req.params;
  if (typeof slug !== "string" || slug.length === 0) {
    throw new ValidationError("A single, non-empty 'slug' path parameter is required.");
  }

  const tenant = await tenantRepository.findBySlug(slug);
  if (!tenant || !tenant.isActive) {
    throw new NotFoundError(`Tenant '${slug}' not found.`);
  }

  req.publicTenant = tenant;
  next();
}

/**
 * Narrows `req.publicTenant` to a non-optional value, for use by any public
 * controller mounted behind `resolvePublicTenant`. Fails safe with `404
 * NotFoundError` rather than throwing a raw `TypeError` if a handler using
 * this were ever reachable without `resolvePublicTenant` having run first
 * — should not happen given the route wiring in `app.ts`/`routes/public-*`,
 * but this keeps the failure mode safe rather than a 500. Same defensive
 * pattern as `utils/request-auth.ts#getAuth` for the Operator session field.
 */
export function requirePublicTenant(req: Request): Tenant {
  if (!req.publicTenant) {
    throw new NotFoundError("Tenant not found.");
  }
  return req.publicTenant;
}
