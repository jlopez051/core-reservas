import type { Request, Response } from "express";
import type { User } from "@prisma/client";
import type { ApiSuccessResponse } from "@core-reservas/types";
import { userService } from "../services/user.service";
import type { CreateUserInput, UpdateUserInput } from "../schemas/user.schema";
import { ValidationError } from "../errors/domain-error";
import { getAuth } from "../utils/request-auth";

/**
 * HTTP mapping for `/api/users`. Delegates all business logic to
 * `user.service.ts` and responds using the shared `ApiResponse` envelope
 * from `@core-reservas/types`. Request bodies have already been validated
 * and typed by `validateBody` (see `user.routes.ts`) before reaching these
 * handlers.
 *
 * Express 5's router forwards rejected promises from async handlers to the
 * global error handler automatically, so no manual try/catch is needed
 * here — thrown `DomainError`s from the service are mapped to the correct
 * HTTP status by `src/middleware/error-handler.ts`.
 *
 * Hito 5: `tenantId` is ALWAYS taken from `req.auth.tenantId` (populated by
 * `middleware/authenticate.ts`), never from the client's body/query — see
 * `user.routes.ts` for the `authenticate` chain (any authenticated role,
 * per the Hito 5 RBAC matrix).
 *
 * No `deleteUser`/`softDeleteUser` handler: Hito 4 ships no
 * `DELETE /api/users/:id` endpoint (founder decision).
 */

/** POST /api/users */
export async function createUser(req: Request, res: Response<ApiSuccessResponse<User>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const input = req.body as CreateUserInput;
  const user = await userService.createUser(tenantId, input);
  res.status(201).json({ success: true, data: user });
}

/** GET /api/users — scoped to the authenticated operator's own tenant. */
export async function listUsers(req: Request, res: Response<ApiSuccessResponse<User[]>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const users = await userService.listUsers(tenantId);
  res.status(200).json({ success: true, data: users });
}

/** GET /api/users/:id — 404 if the id belongs to another tenant. */
export async function getUserById(req: Request, res: Response<ApiSuccessResponse<User>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const user = await userService.getUserById(tenantId, getIdParam(req));
  res.status(200).json({ success: true, data: user });
}

/** PATCH /api/users/:id — only `name` is editable (`phoneNumber` is
 * rejected at the schema/validation layer with 400, see `user.schema.ts`).
 * 404 if the id belongs to another tenant. */
export async function updateUser(req: Request, res: Response<ApiSuccessResponse<User>>): Promise<void> {
  const { tenantId } = getAuth(req);
  const input = req.body as UpdateUserInput;
  const user = await userService.updateUser(tenantId, getIdParam(req), input);
  res.status(200).json({ success: true, data: user });
}

/**
 * Narrows `req.params.id` to a plain string. Express's route params are
 * typed `string | string[]` to account for repeatable path segments
 * (e.g. `:id*`), which none of these routes use — a `:id[]` value here
 * would indicate a malformed request, so it is rejected as a 400 rather
 * than silently coerced.
 */
function getIdParam(req: Request): string {
  const { id } = req.params;
  if (typeof id !== "string" || id.length === 0) {
    throw new ValidationError("A single, non-empty 'id' path parameter is required.");
  }
  return id;
}
