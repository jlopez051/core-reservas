"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { PublicTenantDto } from "@/types/public";

/**
 * Client-side access to the public tenant DTO already resolved server-side
 * by `app/(public)/[slug]/layout.tsx` (a Server Component, via
 * `lib/public-api.ts#getPublicTenant`). Mirrors the shape of
 * `lib/session-context.tsx`'s `SessionProvider`/`useSession` pattern for
 * the dashboard, but is a DISTINCT module: the public portal never has an
 * `Operator` session, and `lib/session-context.tsx` is dashboard-only (see
 * `eslint.config.mjs`'s import-boundary rule) — this file exists so
 * `app/(public)/[slug]/page.tsx` and `components/public/**` never need to
 * import it.
 */
const PublicTenantContext = createContext<PublicTenantDto | null>(null);

export function PublicTenantProvider({
  tenant,
  children,
}: {
  tenant: PublicTenantDto;
  children: ReactNode;
}) {
  return <PublicTenantContext.Provider value={tenant}>{children}</PublicTenantContext.Provider>;
}

/**
 * Returns the resolved public tenant. Throws if called outside a
 * `PublicTenantProvider` — every route under `app/(public)/[slug]/` is
 * wrapped in one by `app/(public)/[slug]/layout.tsx`, so this should never
 * happen for a component actually rendered on a portal route.
 */
export function usePublicTenant(): PublicTenantDto {
  const tenant = useContext(PublicTenantContext);
  if (!tenant) {
    throw new Error(
      "usePublicTenant() must be called within a <PublicTenantProvider> (app/(public)/[slug]/layout.tsx).",
    );
  }
  return tenant;
}
