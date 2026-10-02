import type { OperatorRole } from "@core-reservas/types";

/**
 * Hand-picked DTO matching the JSON shape `GET/POST/PATCH /api/operators`
 * returns — mirrors `apps/api/src/services/operator.service.ts#SafeOperator`
 * (`Omit<Operator, "passwordHash">`), re-verified by reading that file
 * directly before writing this: `operator.controller.ts` NEVER returns
 * `passwordHash` in any response (root CLAUDE.md section 4), so this type
 * deliberately has no such field either. Deliberately NOT importing
 * `@prisma/client`'s `Operator` type into `apps/web` — same convention
 * `types/resource.ts`/`types/service.ts`/`types/user.ts` already
 * established.
 *
 * `role` reuses the shared `OperatorRole` union from `@core-reservas/types`
 * (already the type `hooks/use-can.ts`/`components/auth/role-gate.tsx`
 * consume for the acting Operator's own role) rather than redeclaring a
 * local union — keeps both "roles" concepts (the session's own role, and a
 * team member's role shown in this screen) as the exact same type.
 */
export interface OperatorDto {
  id: string;
  tenantId: string;
  email: string;
  role: OperatorRole;
  /** Unlike `Resource`/`Service` (Hito 7 Tanda 1), `GET /api/operators`
   * does NOT filter by `isActive` (verified in
   * `apps/api/src/repositories/operator.repository.ts#findMany` — no
   * `where: { isActive: true }` at all) — every operator, active or not,
   * is always in the list. `PATCH { isActive }` can toggle in BOTH
   * directions (`updateOperatorSchema` accepts `isActive: boolean`
   * unconditionally) — "desactivar" and "reactivar" are both just a
   * `PATCH`, unlike `Resource`/`Service`'s one-way soft-delete. */
  isActive: boolean;
  /** ISO 8601 string — `Date` serializes to this over JSON. */
  createdAt: string;
  /** Hito 21c: name shown in the team list; `null` = show the email. */
  displayName: string | null;
  /** Hito 21c: the resource this account works as, if any. */
  resourceId: string | null;
}

/** `GET /api/operators/:id/activity` (Hito 21c). */
export interface OperatorActivityDto {
  windowDays: number;
  notesWritten: number;
  notesInWindow: number;
  lastNoteAt: string | null;
}
