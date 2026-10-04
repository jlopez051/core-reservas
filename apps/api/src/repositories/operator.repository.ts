import type { Operator, OperatorRole, Prisma } from "@prisma/client";
import { prisma } from "./prisma-client";

/** Data accepted by `create`/`update`. Uses the "unchecked" input variant so
 * `tenantId` is set directly as a scalar (rather than through a nested
 * `tenant: { connect: ... }` relation), matching `resource.repository.ts` /
 * `service.repository.ts` / `user.repository.ts`. */
export type OperatorCreateData = Prisma.OperatorUncheckedCreateInput;
export type OperatorUpdateData = Prisma.OperatorUncheckedUpdateInput;

export interface FindManyOperatorOptions {
  /** Restrict results to a single tenant. Always passed in practice —
   * `Operator` listing is always scoped to the authenticated admin's own
   * tenant (see `operator.service.ts`). */
  tenantId?: string;
  /** Restrict results to a single role. Added for
   * `services/notification.service.ts` (Hito 8, Fase 4), which only wants
   * the `TENANT_ADMIN`s of a tenant — same optional-filter shape as
   * `service.repository.ts#FindManyServiceOptions.tenantId`. */
  role?: OperatorRole;
  /** Restrict results to `isActive: true`/`false`. Left unset (no filter,
   * matching every existing caller's behavior) unless explicitly passed. */
  isActive?: boolean;
}

/**
 * Prisma-based data access for the `Operator` entity. This is the only
 * module allowed to import `@prisma/client` for operators —
 * `operator.service.ts` / `auth.service.ts` depend on this module, never on
 * Prisma directly (see `src/repositories/README.md`).
 *
 * No `softDelete`/`delete` here: Hito 5 ships no `DELETE /api/operators/:id`
 * endpoint (same "no DELETE" criterion the founder applied to `User` in
 * Hito 4).
 */
/** What `authenticate` needs to re-check a session on every request (Hito 26a). */
export interface OperatorSessionState {
  tenantId: string;
  role: OperatorRole;
  isActive: boolean;
  sessionsValidFrom: Date | null;
  tenantIsActive: boolean;
}

export const operatorRepository = {
  /** Session state of one operator, or `null` if it doesn't exist. Primary-key lookup. */
  async findSessionState(id: string): Promise<OperatorSessionState | null> {
    const row = await prisma.operator.findUnique({
      where: { id },
      select: { tenantId: true, role: true, isActive: true, sessionsValidFrom: true, tenant: { select: { isActive: true } } },
    });
    if (!row) {
      return null;
    }
    return {
      tenantId: row.tenantId,
      role: row.role,
      isActive: row.isActive,
      sessionsValidFrom: row.sessionsValidFrom,
      tenantIsActive: row.tenant.isActive,
    };
  },

  create(data: OperatorCreateData): Promise<Operator> {
    return prisma.operator.create({ data });
  },

  findById(id: string): Promise<Operator | null> {
    return prisma.operator.findUnique({ where: { id } });
  },

  /** Looks up an operator by the `(tenantId, email)` compound unique index
   * — used both for the login flow (after resolving `tenantId` from the
   * request's `tenantSlug`/`tenantId`) and to pre-check for conflicts
   * before `create`, the same pattern `tenant.service.ts` uses for `slug`. */
  findByTenantAndEmail(tenantId: string, email: string): Promise<Operator | null> {
    return prisma.operator.findUnique({
      where: { tenantId_email: { tenantId, email } },
    });
  },

  /** Hito 21c: CRM notes an operator wrote, total and since `since`, and the latest date. */
  async findNoteActivity(
    tenantId: string,
    operatorId: string,
    since: Date,
  ): Promise<{ total: number; recent: number; lastAt: Date | null }> {
    const where = { tenantId, operatorId };
    const [total, recent, last] = await Promise.all([
      prisma.userNote.count({ where }),
      prisma.userNote.count({ where: { ...where, createdAt: { gte: since } } }),
      prisma.userNote.findFirst({ where, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    ]);
    return { total, recent, lastAt: last?.createdAt ?? null };
  },

  /** Hito 21c: the account linked to a resource, if any. */
  findByResourceId(resourceId: string): Promise<Operator | null> {
    return prisma.operator.findUnique({ where: { resourceId } });
  },

  findMany(options: FindManyOperatorOptions = {}): Promise<Operator[]> {
    return prisma.operator.findMany({
      where: {
        ...(options.tenantId !== undefined ? { tenantId: options.tenantId } : {}),
        ...(options.role !== undefined ? { role: options.role } : {}),
        ...(options.isActive !== undefined ? { isActive: options.isActive } : {}),
      },
      orderBy: { createdAt: "desc" },
    });
  },

  /** Scoped to `tenantId` as well as `id`: a write never reaches another tenant's row (throws if none matches). */
  update(tenantId: string, id: string, data: OperatorUpdateData): Promise<Operator> {
    return prisma.operator.update({ where: { id, tenantId }, data });
  },
};
