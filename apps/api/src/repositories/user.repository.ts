import type { Prisma, User } from "@prisma/client";
import { prisma } from "./prisma-client";

/** Data accepted by `create`/`update`, excluding the `bookings` relation —
 * this repository only ever touches the `User` table itself. Uses the
 * "unchecked" input variant so `tenantId` is set directly as a scalar
 * (rather than through a nested `tenant: { connect: ... }` relation),
 * matching `resource.repository.ts` / `service.repository.ts`. */
export type UserCreateData = Omit<Prisma.UserUncheckedCreateInput, "bookings">;
export type UserUpdateData = Omit<Prisma.UserUncheckedUpdateInput, "bookings">;

export interface FindManyUserOptions {
  /** Restrict results to a single tenant. */
  tenantId?: string;
}

/**
 * Prisma-based data access for the `User` entity. This is the only module
 * allowed to import `@prisma/client` for users — `user.service.ts` depends
 * on this module, never on Prisma directly (see
 * `src/repositories/README.md`).
 *
 * No `softDelete` here: Hito 4 ships no `DELETE /api/users/:id` endpoint
 * (founder decision — see `docs/hitos/04_user_booking_crud.md`).
 */
export const userRepository = {
  create(data: UserCreateData): Promise<User> {
    return prisma.user.create({ data });
  },

  findById(id: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { id } });
  },

  /** Looks up a user by the `(tenantId, phoneNumber)` compound unique index
   * added in the `add_user_phone_unique_per_tenant` migration — used to
   * pre-check for conflicts before `create`, the same pattern
   * `tenant.service.ts` uses for `slug`. */
  findByTenantAndPhone(tenantId: string, phoneNumber: string): Promise<User | null> {
    return prisma.user.findUnique({
      where: { tenantId_phoneNumber: { tenantId, phoneNumber } },
    });
  },

  findMany(options: FindManyUserOptions = {}): Promise<User[]> {
    return prisma.user.findMany({
      where: options.tenantId !== undefined ? { tenantId: options.tenantId } : undefined,
      orderBy: { createdAt: "desc" },
    });
  },

  /** Scoped to `tenantId` as well as `id`: a write never reaches another tenant's row (throws if none matches). */
  update(tenantId: string, id: string, data: UserUpdateData): Promise<User> {
    return prisma.user.update({ where: { id, tenantId }, data });
  },
};
