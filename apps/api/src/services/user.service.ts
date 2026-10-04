import type { User } from "@prisma/client";
import { userRepository, type UserCreateData, type UserUpdateData } from "../repositories/user.repository";
import { ConflictError, NotFoundError, ValidationError } from "../errors/domain-error";
import { isNonBlankName, isValidEmail, isValidPhoneNumber } from "../validation/user.rules";
import type { CreateUserInput, UpdateUserInput } from "../schemas/user.schema";

/**
 * Business logic for the `User` entity (the SaaS's end customer — never
 * call this "cliente final" in code, but it maps to that domain concept;
 * see root CLAUDE.md, section 2). Framework-agnostic: knows nothing about
 * Express or HTTP status codes, only about {@link ConflictError} /
 * {@link NotFoundError} / {@link ValidationError}, which the controller's
 * error handler maps to the right response.
 *
 * Hito 5: every method now takes the acting Operator's `tenantId` as an
 * explicit parameter (always sourced from `req.auth.tenantId` by
 * `user.controller.ts`, never from client input — see `user.schema.ts`).
 * `getUserById`/`updateUser` return the SAME `404 NotFoundError` whether
 * the id doesn't exist at all or belongs to a different tenant.
 *
 * PII note (root CLAUDE.md, section 4): none of the error messages thrown
 * here ever include the raw `phoneNumber` — conflicts and lookups are
 * always reported by `id`/`tenantId` only. Use
 * `src/utils/pii.ts#maskPhoneNumber` at any call site that still needs to
 * display/log a phone number (e.g. future WhatsApp bot logs).
 */
export const userService = {
  async createUser(tenantId: string, input: CreateUserInput): Promise<User> {
    assertValidUserFields(input);

    const existing = await userRepository.findByTenantAndPhone(tenantId, input.phoneNumber);
    if (existing) {
      throw new ConflictError(`A user with this phone number already exists for tenant '${tenantId}'.`);
    }

    const data: UserCreateData = {
      tenantId,
      name: input.name,
      phoneNumber: input.phoneNumber,
    };

    return userRepository.create(data);
  },

  async listUsers(tenantId: string): Promise<User[]> {
    return userRepository.findMany({ tenantId });
  },

  async getUserById(tenantId: string, id: string): Promise<User> {
    return findOwnUserOrThrow(tenantId, id);
  },

  /** Updates `name` (required on every call, unchanged since Hito 4) and,
   * as of Hito 9 Fase A, optionally `email` — `phoneNumber` is still not
   * editable via API in this hito. `updateUserSchema` already rejects a
   * body containing `phoneNumber` (or any other unknown field) with 400
   * before this is called; this re-check exists so the same invariant
   * holds for any future non-HTTP caller. */
  async updateUser(tenantId: string, id: string, input: UpdateUserInput): Promise<User> {
    const existing = await findOwnUserOrThrow(tenantId, id);
    // Hito 20f, A4: an erased customer stays erased; personal data can't be
    // written back onto the row.
    if (existing.anonymizedAt) {
      throw new ConflictError(`User '${id}' was erased.`);
    }

    assertValidUserFields(input);

    const data: UserUpdateData = {
      name: input.name,
      ...(input.email !== undefined ? { email: input.email } : {}),
    };

    return userRepository.update(tenantId, id, data);
  },
};

/** Re-validates the format-level business rules (name/phone) for whichever
 * fields are present on the input. Throws {@link ValidationError} (400) on
 * the first violation found. */
function assertValidUserFields(input: CreateUserInput | UpdateUserInput): void {
  if ("name" in input && input.name !== undefined && !isNonBlankName(input.name)) {
    throw new ValidationError("name must not be blank.");
  }
  if ("phoneNumber" in input && input.phoneNumber !== undefined && !isValidPhoneNumber(input.phoneNumber)) {
    throw new ValidationError("phoneNumber must be digits only, optionally prefixed with '+' (6-15 digits).");
  }
  if ("email" in input && input.email !== undefined && !isValidEmail(input.email)) {
    throw new ValidationError("email must be a valid email address.");
  }
}

/** Throws {@link NotFoundError} (404) if no `User` exists with this id IN
 * this `tenantId` — same status code whether it doesn't exist at all or
 * belongs to a different tenant. */
async function findOwnUserOrThrow(tenantId: string, id: string): Promise<User> {
  const user = await userRepository.findById(id);
  if (!user || user.tenantId !== tenantId) {
    throw new NotFoundError(`User '${id}' not found.`);
  }
  return user;
}
