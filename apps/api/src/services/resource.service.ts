import type { Prisma, Resource, ResourceTimeOff } from "@prisma/client";
import {
  resourceRepository,
  type ResourceCreateData,
  type ResourceUpdateData,
} from "../repositories/resource.repository";
import { resourceAvailabilityRepository } from "../repositories/resource-availability.repository";
import { serviceRepository } from "../repositories/service.repository";
import { bookingRepository } from "../repositories/booking.repository";
import { NotFoundError, ValidationError } from "../errors/domain-error";
import { isNonBlankName } from "../validation/resource.rules";
import { validateTimeOff } from "../validation/resource-availability.rules";
import type { CreateResourceInput, CreateTimeOffInput, UpdateResourceInput } from "../schemas/resource.schema";

/** A `Resource` plus the services it offers (Hito 21c). `serviceIds: []` = every service. */
export type ResourceWithServices = Resource & { serviceIds: string[] };

/** Result of creating a time-off period: the row and how many active bookings fall inside it. */
export interface CreatedTimeOff {
  timeOff: ResourceTimeOff;
  /** `PENDING`/`CONFIRMED` bookings already inside the period. They are NOT cancelled. */
  overlappingBookingCount: number;
}

/** How far back the time-off list of a resource reaches. */
const TIME_OFF_LIST_LOOKBACK_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Business logic for the `Resource` entity. Framework-agnostic: knows
 * nothing about Express or HTTP status codes, only about {@link NotFoundError}
 * / {@link ValidationError}, which the controller's error handler maps to
 * the right response.
 *
 * Hito 5: every method now takes the acting Operator's `tenantId` as an
 * explicit parameter (always sourced from `req.auth.tenantId` by
 * `resource.controller.ts`, never from client input — see
 * `resource.schema.ts`). `tenantId` is no longer re-targetable via
 * `PATCH`, and `getResourceById`/`updateResource`/`softDeleteResource` all
 * return the SAME `404 NotFoundError` whether the id doesn't exist at all
 * or belongs to a different tenant — never leak cross-tenant existence
 * (same pattern `booking.service.ts` established in Hito 4).
 */
export const resourceService = {
  async createResource(tenantId: string, input: CreateResourceInput): Promise<ResourceWithServices> {
    assertValidResourceFields(input);

    const data: ResourceCreateData = {
      tenantId,
      name: input.name,
      ...(input.kind !== undefined ? { kind: input.kind } : {}),
    };

    const resource = await resourceRepository.create(data);
    return { ...resource, serviceIds: [] };
  },

  async listResources(tenantId: string): Promise<ResourceWithServices[]> {
    const [resources, offered] = await Promise.all([
      resourceRepository.findMany({ tenantId }),
      resourceAvailabilityRepository.findOfferedServiceIdsOfTenant(tenantId),
    ]);
    return resources.map((resource) => ({ ...resource, serviceIds: offered.get(resource.id) ?? [] }));
  },

  async getResourceById(tenantId: string, id: string): Promise<ResourceWithServices> {
    const resource = await findOwnResourceOrThrow(tenantId, id);
    return { ...resource, serviceIds: await resourceAvailabilityRepository.findOfferedServiceIds(id) };
  },

  /**
   * Updates name, kind, own hours and offered services (Hito 21c).
   * `serviceIds` replaces the whole list; every id must be an active service
   * of the same tenant (else `400`). `workingHours: null` = business hours.
   */
  async updateResource(tenantId: string, id: string, input: UpdateResourceInput): Promise<ResourceWithServices> {
    await findOwnResourceOrThrow(tenantId, id);

    assertValidResourceFields(input);

    if (input.serviceIds !== undefined) {
      await assertServicesBelongToTenant(tenantId, input.serviceIds);
    }

    const data: ResourceUpdateData = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.kind !== undefined ? { kind: input.kind } : {}),
      ...(input.workingHours !== undefined
        ? { workingHours: input.workingHours === null ? null : (input.workingHours as Prisma.InputJsonObject) }
        : {}),
    };

    const resource = await resourceRepository.update(tenantId, id, data);
    if (input.serviceIds !== undefined) {
      await resourceAvailabilityRepository.replaceOfferedServices(id, [...new Set(input.serviceIds)]);
    }
    return { ...resource, serviceIds: await resourceAvailabilityRepository.findOfferedServiceIds(id) };
  },

  /** Time off of the resource that ends after 30 days ago, earliest first. */
  async listTimeOffs(tenantId: string, resourceId: string): Promise<ResourceTimeOff[]> {
    await findOwnResourceOrThrow(tenantId, resourceId);
    return resourceAvailabilityRepository.findTimeOffs(resourceId, new Date(Date.now() - TIME_OFF_LIST_LOOKBACK_DAYS * MS_PER_DAY));
  },

  /**
   * Adds a time-off period. Bookings already inside it are kept (the
   * business decides what to do with them) and counted in the result so the
   * panel can warn. New bookings inside it are rejected by `createBooking`.
   */
  async createTimeOff(tenantId: string, resourceId: string, input: CreateTimeOffInput): Promise<CreatedTimeOff> {
    await findOwnResourceOrThrow(tenantId, resourceId);
    const reason = input.reason && input.reason.length > 0 ? input.reason : null;
    const problem = validateTimeOff(input.startTime, input.endTime, reason);
    if (problem === "INVALID_INTERVAL") throw new ValidationError("endTime must be strictly after startTime.");
    if (problem === "TOO_LONG") throw new ValidationError("A time-off period can last at most one year.");
    if (problem === "REASON_TOO_LONG") throw new ValidationError("reason is too long.");

    const timeOff = await resourceAvailabilityRepository.createTimeOff({
      tenantId,
      resourceId,
      startTime: input.startTime,
      endTime: input.endTime,
      reason,
    });
    const overlapping = await bookingRepository.findOverlapping(resourceId, input.startTime, input.endTime);
    return { timeOff, overlappingBookingCount: overlapping.length };
  },

  /** Deletes a time-off period; `404` if it is not this resource's. */
  async deleteTimeOff(tenantId: string, resourceId: string, timeOffId: string): Promise<void> {
    await findOwnResourceOrThrow(tenantId, resourceId);
    const timeOff = await resourceAvailabilityRepository.findTimeOffById(timeOffId);
    if (!timeOff || timeOff.resourceId !== resourceId || timeOff.tenantId !== tenantId) {
      throw new NotFoundError(`Time off '${timeOffId}' not found.`);
    }
    await resourceAvailabilityRepository.deleteTimeOff(tenantId, timeOffId);
  },

  /** Soft-delete: sets `isActive = false`. Does not remove the row. */
  async softDeleteResource(tenantId: string, id: string): Promise<Resource> {
    await findOwnResourceOrThrow(tenantId, id);
    return resourceRepository.softDelete(tenantId, id);
  },
};

/** Re-validates the format-level business rules for whichever fields are
 * present on the input. Throws {@link ValidationError} (400) on the first
 * violation found. */
function assertValidResourceFields(input: CreateResourceInput | UpdateResourceInput): void {
  if (input.name !== undefined && !isNonBlankName(input.name)) {
    throw new ValidationError("name must not be blank.");
  }
}

/** Every id must be a service of `tenantId` (active or not: a paused
 * service can stay assigned). Throws {@link ValidationError} otherwise,
 * without saying which ids exist elsewhere. */
async function assertServicesBelongToTenant(tenantId: string, serviceIds: readonly string[]): Promise<void> {
  if (serviceIds.length === 0) return;
  const own = new Set((await serviceRepository.findMany({ tenantId, includeInactive: true })).map((service) => service.id));
  if (!serviceIds.every((serviceId) => own.has(serviceId))) {
    throw new ValidationError("serviceIds must be services of this business.");
  }
}

/** Throws {@link NotFoundError} (404) if no `Resource` exists with this id
 * IN this `tenantId` — same status code whether it doesn't exist at all or
 * belongs to a different tenant. */
async function findOwnResourceOrThrow(tenantId: string, id: string): Promise<Resource> {
  const resource = await resourceRepository.findById(id);
  if (!resource || resource.tenantId !== tenantId) {
    throw new NotFoundError(`Resource '${id}' not found.`);
  }
  return resource;
}
