import type { ResourceTimeOff } from "@prisma/client";
import { prisma } from "./prisma-client";

/** Data accepted by {@link resourceAvailabilityRepository.createTimeOff}. */
export interface TimeOffCreateData {
  tenantId: string;
  resourceId: string;
  startTime: Date;
  endTime: Date;
  reason: string | null;
}

/**
 * Prisma access for what a `Resource` offers and when it is away (Hito 21c):
 * `ResourceService` and `ResourceTimeOff`. Callers always pass ids already
 * checked against the operator's tenant (`resource.service.ts`); the
 * tenant-wide reads filter by `tenantId` themselves.
 */
export const resourceAvailabilityRepository = {
  /** Service ids the resource offers; `[]` = offers every service. */
  async findOfferedServiceIds(resourceId: string): Promise<string[]> {
    const rows = await prisma.resourceService.findMany({ where: { resourceId }, select: { serviceId: true } });
    return rows.map((row) => row.serviceId);
  },

  /** Offered service ids of every resource of the tenant that has any. */
  async findOfferedServiceIdsOfTenant(tenantId: string): Promise<Map<string, string[]>> {
    const rows = await prisma.resourceService.findMany({
      where: { resource: { tenantId } },
      select: { resourceId: true, serviceId: true },
    });
    const byResource = new Map<string, string[]>();
    for (const row of rows) {
      byResource.set(row.resourceId, [...(byResource.get(row.resourceId) ?? []), row.serviceId]);
    }
    return byResource;
  },

  /** Replaces the offered services in one transaction. */
  async replaceOfferedServices(resourceId: string, serviceIds: readonly string[]): Promise<void> {
    await prisma.$transaction([
      prisma.resourceService.deleteMany({ where: { resourceId } }),
      prisma.resourceService.createMany({ data: serviceIds.map((serviceId) => ({ resourceId, serviceId })) }),
    ]);
  },

  /** Time off of one resource ending after `from`, earliest first. */
  findTimeOffs(resourceId: string, from: Date): Promise<ResourceTimeOff[]> {
    return prisma.resourceTimeOff.findMany({
      where: { resourceId, endTime: { gt: from } },
      orderBy: { startTime: "asc" },
    });
  },

  /** Time off of every resource of the tenant ending after `from`. */
  findTimeOffsOfTenant(tenantId: string, from: Date): Promise<ResourceTimeOff[]> {
    return prisma.resourceTimeOff.findMany({
      where: { tenantId, endTime: { gt: from } },
      orderBy: { startTime: "asc" },
    });
  },

  findTimeOffById(id: string): Promise<ResourceTimeOff | null> {
    return prisma.resourceTimeOff.findUnique({ where: { id } });
  },

  createTimeOff(data: TimeOffCreateData): Promise<ResourceTimeOff> {
    return prisma.resourceTimeOff.create({ data });
  },

  /** Physical delete: a time-off period has no history worth keeping. */
  async deleteTimeOff(tenantId: string, id: string): Promise<void> {
    await prisma.resourceTimeOff.delete({ where: { id, tenantId } });
  },
};
