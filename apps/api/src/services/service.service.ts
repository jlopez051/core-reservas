import type { Service } from "@prisma/client";
import {
  serviceRepository,
  type ServiceCreateData,
  type ServiceUpdateData,
} from "../repositories/service.repository";
import { NotFoundError, ValidationError } from "../errors/domain-error";
import { isNonBlankName, isNonNegativePrice, isPositiveIntegerDuration } from "../validation/service.rules";
import type { CreateServiceInput, UpdateServiceInput } from "../schemas/service.schema";

/**
 * Business logic for the `Service` entity. Framework-agnostic: knows
 * nothing about Express or HTTP status codes, only about {@link NotFoundError}
 * / {@link ValidationError}, which the controller's error handler maps to
 * the right response.
 *
 * Hito 5: every method now takes the acting Operator's `tenantId` as an
 * explicit parameter (always sourced from `req.auth.tenantId` by
 * `service.controller.ts`, never from client input — see
 * `service.schema.ts`). `tenantId` is no longer re-targetable via `PATCH`,
 * and lookups return the SAME `404 NotFoundError` whether the id doesn't
 * exist at all or belongs to a different tenant.
 */
export const serviceService = {
  async createService(tenantId: string, input: CreateServiceInput): Promise<Service> {
    assertValidServiceFields(input);

    const data: ServiceCreateData = {
      tenantId,
      name: input.name,
      durationMin: input.durationMin,
      price: input.price,
      description: input.description ?? null,
      imageUrl: input.imageUrl ?? null,
    };

    return serviceRepository.create(data);
  },

  async listServices(tenantId: string): Promise<Service[]> {
    return serviceRepository.findMany({ tenantId });
  },

  async getServiceById(tenantId: string, id: string): Promise<Service> {
    return findOwnServiceOrThrow(tenantId, id);
  },

  async updateService(tenantId: string, id: string, input: UpdateServiceInput): Promise<Service> {
    await findOwnServiceOrThrow(tenantId, id);

    assertValidServiceFields(input);

    const data: ServiceUpdateData = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.durationMin !== undefined ? { durationMin: input.durationMin } : {}),
      ...(input.price !== undefined ? { price: input.price } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
    };

    return serviceRepository.update(tenantId, id, data);
  },

  /** Soft-delete: sets `isActive = false`. Does not remove the row. */
  async softDeleteService(tenantId: string, id: string): Promise<Service> {
    await findOwnServiceOrThrow(tenantId, id);
    return serviceRepository.softDelete(tenantId, id);
  },
};

/** Re-validates the format-level business rules for whichever fields are
 * present on the input. Throws {@link ValidationError} (400) on the first
 * violation found. */
function assertValidServiceFields(input: CreateServiceInput | UpdateServiceInput): void {
  if (input.name !== undefined && !isNonBlankName(input.name)) {
    throw new ValidationError("name must not be blank.");
  }
  if (input.durationMin !== undefined && !isPositiveIntegerDuration(input.durationMin)) {
    throw new ValidationError("durationMin must be a positive integer (minutes).");
  }
  if (input.price !== undefined && !isNonNegativePrice(input.price)) {
    throw new ValidationError("price must be >= 0.");
  }
}

/** Throws {@link NotFoundError} (404) if no `Service` exists with this id
 * IN this `tenantId` — same status code whether it doesn't exist at all or
 * belongs to a different tenant. */
async function findOwnServiceOrThrow(tenantId: string, id: string): Promise<Service> {
  const service = await serviceRepository.findById(id);
  if (!service || service.tenantId !== tenantId) {
    throw new NotFoundError(`Service '${id}' not found.`);
  }
  return service;
}
