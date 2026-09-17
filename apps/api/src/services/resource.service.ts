import type { Resource } from "@prisma/client";
import {
  resourceRepository,
  type ResourceCreateData,
  type ResourceUpdateData,
} from "../repositories/resource.repository";
import { NotFoundError, ValidationError } from "../errors/domain-error";
import { isNonBlankName } from "../validation/resource.rules";
import type { CreateResourceInput, UpdateResourceInput } from "../schemas/resource.schema";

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
  async createResource(tenantId: string, input: CreateResourceInput): Promise<Resource> {
    assertValidResourceFields(input);

    const data: ResourceCreateData = {
      tenantId,
      name: input.name,
    };

    return resourceRepository.create(data);
  },

  async listResources(tenantId: string): Promise<Resource[]> {
    return resourceRepository.findMany({ tenantId });
  },

  async getResourceById(tenantId: string, id: string): Promise<Resource> {
    return findOwnResourceOrThrow(tenantId, id);
  },

  async updateResource(tenantId: string, id: string, input: UpdateResourceInput): Promise<Resource> {
    await findOwnResourceOrThrow(tenantId, id);

    assertValidResourceFields(input);

    const data: ResourceUpdateData = {
      ...(input.name !== undefined ? { name: input.name } : {}),
    };

    return resourceRepository.update(id, data);
  },

  /** Soft-delete: sets `isActive = false`. Does not remove the row. */
  async softDeleteResource(tenantId: string, id: string): Promise<Resource> {
    await findOwnResourceOrThrow(tenantId, id);
    return resourceRepository.softDelete(id);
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
