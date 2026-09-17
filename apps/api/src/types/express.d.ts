import type { AuthenticatedOperator } from "@core-reservas/types";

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
    }
  }
}

export {};
