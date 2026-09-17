"use client";

import type { OperatorRole } from "@core-reservas/types";
import { useSession } from "@/lib/session-context";

/**
 * UX-only capability check (Fase 0): hides/disables mutation controls
 * (create/edit/deactivate buttons) the acting Operator's role wouldn't be
 * allowed to use anyway.
 *
 * This is NOT a security boundary and never replaces one — `apps/api`'s
 * RBAC (`middleware/authorize.ts`, matrix in `docs/hitos/05_auth_rbac.md`)
 * is the real enforcement and rejects with `403 FORBIDDEN` regardless of
 * what this hook returns, even if someone bypasses the UI entirely (curl,
 * devtools). See the Tanda 1 verification step that forces a raw
 * `POST /api/resources` as `TENANT_STAFF` to prove this.
 *
 * @param allowedRoles - roles allowed to perform the guarded action.
 */
export function useCan(...allowedRoles: OperatorRole[]): boolean {
  const { role } = useSession();
  return allowedRoles.includes(role);
}
