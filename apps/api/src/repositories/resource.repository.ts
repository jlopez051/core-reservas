import type { Prisma, Resource } from "@prisma/client";
import { prisma } from "./prisma-client";

/** Data accepted by `create`/`update`, excluding the `bookings` relation —
 * this repository only ever touches the `Resource` table itself. Uses the
 * "unchecked" input variant so `tenantId` is set directly as a scalar
 * (rather than through a nested `tenant: { connect: ... }` relation). */
export type ResourceCreateData = Omit<Prisma.ResourceUncheckedCreateInput, "bookings">;
export type ResourceUpdateData = Omit<Prisma.ResourceUncheckedUpdateInput, "bookings">;

export interface FindManyResourceOptions {
  /** Include soft-deleted (`isActive: false`) resources. Defaults to `false`. */
  includeInactive?: boolean;
  /** Restrict results to a single tenant. */
  tenantId?: string;
}

/**
 * Prisma-based data access for the `Resource` entity. This is the only
 * module allowed to import `@prisma/client` for resources —
 * `resource.service.ts` depends on this module, never on Prisma directly
 * (see `src/repositories/README.md`).
 */
export const resourceRepository = {
  create(data: ResourceCreateData): Promise<Resource> {
    return prisma.resource.create({ data });
  },

  findById(id: string): Promise<Resource | null> {
    return prisma.resource.findUnique({ where: { id } });
  },

  findMany(options: FindManyResourceOptions = {}): Promise<Resource[]> {
    return prisma.resource.findMany({
      where: {
        ...(options.includeInactive ? {} : { isActive: true }),
        ...(options.tenantId !== undefined ? { tenantId: options.tenantId } : {}),
      },
      orderBy: { createdAt: "desc" },
    });
  },

  update(id: string, data: ResourceUpdateData): Promise<Resource> {
    return prisma.resource.update({ where: { id }, data });
  },

  /** Soft-delete: sets `isActive = false`. Never removes the row. */
  softDelete(id: string): Promise<Resource> {
    return prisma.resource.update({ where: { id }, data: { isActive: false } });
  },
};
