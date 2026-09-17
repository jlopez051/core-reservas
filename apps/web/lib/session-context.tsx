"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { AuthenticatedOperator } from "@core-reservas/types";

/**
 * Client-side access to the already-authenticated operator, populated ONCE
 * by `app/(dashboard)/layout.tsx` (a Server Component) from its own
 * `getCurrentOperator()` call, and handed down via `SessionProvider`. Any
 * Client Component under the dashboard reads it with `useSession()`
 * instead of re-fetching `/api/auth/me` itself.
 */
const SessionContext = createContext<AuthenticatedOperator | null>(null);

export function SessionProvider({
  operator,
  children,
}: {
  operator: AuthenticatedOperator;
  children: ReactNode;
}) {
  return <SessionContext.Provider value={operator}>{children}</SessionContext.Provider>;
}

/**
 * Returns the authenticated operator. Throws if called outside a
 * `SessionProvider` — every route under `app/(dashboard)/` is wrapped in
 * one by `app/(dashboard)/layout.tsx`, so this should never happen for a
 * component actually rendered on a dashboard route.
 */
export function useSession(): AuthenticatedOperator {
  const operator = useContext(SessionContext);
  if (!operator) {
    throw new Error("useSession() must be called within a <SessionProvider> (app/(dashboard)/layout.tsx).");
  }
  return operator;
}
