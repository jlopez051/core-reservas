"use client";

import type { ReactNode } from "react";
import type { OperatorRole } from "@core-reservas/types";
import { useCan } from "@/hooks/use-can";

/**
 * Declarative sibling of `useCan()` (Fase 0): renders `children` only if
 * the acting Operator's role is in `allow`, else `fallback` (default:
 * nothing rendered). Same UX-only caveat as `useCan` — see that hook's
 * doc comment; the backend's `authorize()` middleware is the real
 * enforcement.
 *
 * @example
 * <RoleGate allow={["TENANT_ADMIN"]}>
 *   <Button onClick={openCreateDialog}>Nuevo recurso</Button>
 * </RoleGate>
 */
export function RoleGate({
  allow,
  fallback = null,
  children,
}: {
  allow: OperatorRole[];
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const can = useCan(...allow);
  return <>{can ? children : fallback}</>;
}
