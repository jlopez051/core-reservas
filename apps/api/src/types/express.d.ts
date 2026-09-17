import type { AuthenticatedOperator } from "@core-reservas/types";
import type { Tenant } from "@prisma/client";

/**
 * Augments Express's `Request` type with the `auth` field populated by
 * `middleware/authenticate.ts` once the session JWT has been verified.
 * `undefined` before `authenticate` runs (or on routes that don't use it,
 * e.g. platform-key-only Tenant management routes) — `authorize.ts` and
 * route handlers narrow it explicitly rather than asserting non-null.
 *
 * This is a global ambient augmentation (no exports of its own), which is
 * why the file has no top-level runtime code — see the TypeScript
 * "declaration merging" docs for `declare global`.
 */
declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedOperator;
      /**
       * Populated by `middleware/resolve-public-tenant.ts` for the public
       * booking portal routes (Hito 8, Fase 1 — `/api/public/tenants/:slug`
       * and its sub-resources) once `:slug` has resolved to an active
       * `Tenant`. Analogous to `auth` above, but for anonymous end-user
       * requests: a request that carries `publicTenant` NEVER also carries
       * an authenticated `Operator` session, and the two must NEVER be
       * mixed or cross-read — a public request has no `req.auth`, full
       * stop.
       */
      publicTenant?: Tenant;
    }
  }
}

export {};
