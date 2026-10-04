import type { Prisma, Tenant } from "@prisma/client";
import { prisma } from "./prisma-client";

/** Data accepted by `create`/`update`, excluding relations (users, resources,
 * services, bookings) — this repository only ever touches the `Tenant`
 * table itself. */
export type TenantCreateData = Omit<Prisma.TenantCreateInput, "users" | "resources" | "services" | "bookings">;
export type TenantUpdateData = Omit<Prisma.TenantUpdateInput, "users" | "resources" | "services" | "bookings">;

export interface FindManyOptions {
  /** Include soft-deleted (`isActive: false`) tenants. Defaults to `false`. */
  includeInactive?: boolean;
}

/**
 * Prisma-based data access for the `Tenant` entity. This is the only module
 * allowed to import `@prisma/client` for tenants — `tenant.service.ts`
 * depends on this module, never on Prisma directly (see
 * `src/repositories/README.md`).
 */
export const tenantRepository = {
  create(data: TenantCreateData): Promise<Tenant> {
    return prisma.tenant.create({ data });
  },

  findById(id: string): Promise<Tenant | null> {
    return prisma.tenant.findUnique({ where: { id } });
  },

  findBySlug(slug: string): Promise<Tenant | null> {
    return prisma.tenant.findUnique({ where: { slug } });
  },

  findMany(options: FindManyOptions = {}): Promise<Tenant[]> {
    return prisma.tenant.findMany({
      where: options.includeInactive ? undefined : { isActive: true },
      orderBy: { createdAt: "desc" },
    });
  },

  update(id: string, data: TenantUpdateData): Promise<Tenant> {
    return prisma.tenant.update({ where: { id }, data });
  },

  /** WhatsApp fase 1, PR 2: active businesses with WhatsApp notices turned on (`configJson.whatsapp.enabled`), for
   * the production start guard in `server.ts`. */
  countWhatsAppEnabled(): Promise<number> {
    return prisma.tenant.count({
      where: { isActive: true, configJson: { path: ["whatsapp", "enabled"], equals: true } },
    });
  },

  /** Soft-delete: sets `isActive = false`. Never removes the row. */
  softDelete(id: string): Promise<Tenant> {
    return prisma.tenant.update({ where: { id }, data: { isActive: false } });
  },
};
