import type { Operator } from "@prisma/client";
import {
  operatorRepository,
  type OperatorCreateData,
  type OperatorUpdateData,
} from "../repositories/operator.repository";
import { resourceRepository } from "../repositories/resource.repository";
import { ConflictError, NotFoundError, ValidationError } from "../errors/domain-error";
import { isValidEmail, isValidPassword } from "../validation/operator.rules";
import { hashPassword } from "../utils/password";
import { sessionCutoff } from "../validation/session.rules";
import type { CreateOperatorInput, UpdateOperatorInput } from "../schemas/operator.schema";

/** `Operator` minus `passwordHash` — the only shape ever returned by the
 * HTTP layer (root CLAUDE.md section 4: never return a password hash in a
 * response). See `operator.controller.ts` / `auth.controller.ts`. */
export type SafeOperator = Omit<Operator, "passwordHash">;

/** `GET /api/operators/:id/activity` (Hito 21c): what an account did in the panel. */
export interface OperatorActivity {
  windowDays: number;
  notesWritten: number;
  notesInWindow: number;
  lastNoteAt: string | null;
}

const ACTIVITY_WINDOW_DAYS = 28;

/**
 * Business logic for the `Operator` entity (Hito 5). Framework-agnostic:
 * knows nothing about Express or HTTP status codes, only about
 * {@link ConflictError} / {@link NotFoundError} / {@link ValidationError},
 * which the controller's error handler maps to the right response.
 *
 * Every `Operator` is scoped to a `Tenant`. Unlike `Resource`/`Service`/
 * `User`, `tenantId` here is never taken from client input — the
 * controller always supplies it from `req.auth.tenantId` (the
 * authenticated `TENANT_ADMIN`'s own tenant), so there is no
 * `assertTenantExists` check: the tenant is known-good by construction
 * (the admin authenticated against it).
 *
 * No `deleteOperator`: Hito 5 ships no `DELETE /api/operators/:id`
 * endpoint (same "no DELETE" criterion the founder applied to `User` in
 * Hito 4).
 */
export const operatorService = {
  async createOperator(tenantId: string, input: CreateOperatorInput): Promise<SafeOperator> {
    assertValidOperatorFields(input);

    const existing = await operatorRepository.findByTenantAndEmail(tenantId, input.email);
    if (existing) {
      throw new ConflictError(`An operator with this email already exists for tenant '${tenantId}'.`);
    }

    const data: OperatorCreateData = {
      tenantId,
      email: input.email,
      passwordHash: await hashPassword(input.password),
      role: input.role,
    };

    const operator = await operatorRepository.create(data);
    return toSafeOperator(operator);
  },

  async listOperators(tenantId: string): Promise<SafeOperator[]> {
    const operators = await operatorRepository.findMany({ tenantId });
    return operators.map(toSafeOperator);
  },

  /** Throws {@link NotFoundError} (404) if no `Operator` exists with this id
   * IN this `tenantId` — same status code whether it doesn't exist at all
   * or belongs to a different tenant, matching the `Booking` cross-tenant
   * pattern from Hito 4 (never leak existence across tenants). */
  async getOperatorById(tenantId: string, id: string): Promise<SafeOperator> {
    const operator = await findOwnOperatorOrThrow(tenantId, id);
    return toSafeOperator(operator);
  },

  /** CRM notes written by the operator. Bookings do not record who created
   * or confirmed them, so notes are the only per-account activity today. */
  async getOperatorActivity(tenantId: string, id: string): Promise<OperatorActivity> {
    await findOwnOperatorOrThrow(tenantId, id);
    const since = new Date(Date.now() - ACTIVITY_WINDOW_DAYS * 24 * 60 * 60 * 1000);
    const activity = await operatorRepository.findNoteActivity(tenantId, id, since);
    return {
      windowDays: ACTIVITY_WINDOW_DAYS,
      notesWritten: activity.total,
      notesInWindow: activity.recent,
      lastNoteAt: activity.lastAt?.toISOString() ?? null,
    };
  },

  async updateOperator(tenantId: string, id: string, input: UpdateOperatorInput): Promise<SafeOperator> {
    const current = await findOwnOperatorOrThrow(tenantId, id);

    assertValidOperatorFields(input);

    if (input.email !== undefined && input.email !== current.email) {
      const existing = await operatorRepository.findByTenantAndEmail(tenantId, input.email);
      if (existing) {
        throw new ConflictError(`An operator with this email already exists for tenant '${tenantId}'.`);
      }
    }

    if (input.resourceId !== undefined && input.resourceId !== null && input.resourceId !== current.resourceId) {
      await assertResourceLinkable(tenantId, input.resourceId);
    }

    const data: OperatorUpdateData = {
      ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
      ...(input.resourceId !== undefined ? { resourceId: input.resourceId } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.password !== undefined
        ? { passwordHash: await hashPassword(input.password), sessionsValidFrom: sessionCutoff(new Date()) }
        : {}),
      ...(input.role !== undefined ? { role: input.role } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    };

    const operator = await operatorRepository.update(tenantId, id, data);
    return toSafeOperator(operator);
  },
};

/** Hito 21c: the resource must be the tenant's (`400` otherwise, without
 * revealing other tenants' ids) and not linked to another account (`409`). */
async function assertResourceLinkable(tenantId: string, resourceId: string): Promise<void> {
  const resource = await resourceRepository.findById(resourceId);
  if (!resource || resource.tenantId !== tenantId) {
    throw new ValidationError("resourceId must be a resource of this business.");
  }
  const linked = await operatorRepository.findByResourceId(resourceId);
  if (linked) {
    throw new ConflictError("Ese recurso ya está vinculado a otra cuenta.");
  }
}

/** Strips `passwordHash` before a value ever reaches the HTTP layer. */
export function toSafeOperator(operator: Operator): SafeOperator {
  const { passwordHash: _passwordHash, ...safe } = operator;
  return safe;
}

/** Re-validates the format-level business rules (email/password) for
 * whichever fields are present on the input. Throws {@link ValidationError}
 * (400) on the first violation found. */
function assertValidOperatorFields(input: CreateOperatorInput | UpdateOperatorInput): void {
  if (input.email !== undefined && !isValidEmail(input.email)) {
    throw new ValidationError("email must be a valid email address.");
  }
  if (input.password !== undefined && !isValidPassword(input.password)) {
    throw new ValidationError("password must be at least 8 characters.");
  }
}

/** Throws {@link NotFoundError} (404) if no `Operator` exists with this id
 * in this `tenantId`; returns the full row (including `passwordHash`)
 * otherwise, for internal use only — callers must map through
 * {@link toSafeOperator} before returning it to the HTTP layer. */
async function findOwnOperatorOrThrow(tenantId: string, id: string): Promise<Operator> {
  const operator = await operatorRepository.findById(id);
  if (!operator || operator.tenantId !== tenantId) {
    throw new NotFoundError(`Operator '${id}' not found.`);
  }
  return operator;
}
