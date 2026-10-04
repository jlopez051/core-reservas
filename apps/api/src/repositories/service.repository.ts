import type { Prisma, Service } from "@prisma/client";
import { prisma } from "./prisma-client";

/** Data accepted by `create`/`update`, excluding the `bookings` relation —
 * this repository only ever touches the `Service` table itself. Uses the
 * "unchecked" input variant so `tenantId` is set directly as a scalar
 * (rather than through a nested `tenant: { connect: ... }` relation). */
export type ServiceCreateData = Omit<Prisma.ServiceUncheckedCreateInput, "bookings">;
export type ServiceUpdateData = Omit<Prisma.ServiceUncheckedUpdateInput, "bookings">;

export interface FindManyServiceOptions {
  /** Include soft-deleted (`isActive: false`) services. Defaults to `false`. */
  includeInactive?: boolean;
  /** Restrict results to a single tenant. */
  tenantId?: string;
}

/**
 * Prisma-based data access for the `Service` entity. This is the only
 * module allowed to import `@prisma/client` for services —
 * `service.service.ts` depends on this module, never on Prisma directly
 * (see `src/repositories/README.md`).
 */
export const serviceRepository = {
  create(data: ServiceCreateData): Promise<Service> {
    return prisma.service.create({ data });
  },

  findById(id: string): Promise<Service | null> {
    return prisma.service.findUnique({ where: { id } });
  },

  findMany(options: FindManyServiceOptions = {}): Promise<Service[]> {
    return prisma.service.findMany({
      where: {
        ...(options.includeInactive ? {} : { isActive: true }),
        ...(options.tenantId !== undefined ? { tenantId: options.tenantId } : {}),
      },
      orderBy: { createdAt: "desc" },
    });
  },

  /** Scoped to `tenantId` as well as `id`: a write never reaches another tenant's row (throws if none matches). */
  update(tenantId: string, id: string, data: ServiceUpdateData): Promise<Service> {
    return prisma.service.update({ where: { id, tenantId }, data });
  },

  /** Soft-delete: sets `isActive = false`. Never removes the row. */
  softDelete(tenantId: string, id: string): Promise<Service> {
    return prisma.service.update({ where: { id, tenantId }, data: { isActive: false } });
  },
};
