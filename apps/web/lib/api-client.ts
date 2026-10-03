import type { ApiResponse } from "@core-reservas/types";

/**
 * Client-side HTTP helper for `apps/api`, for use from Client Components
 * ONLY (contrast with `lib/api-server.ts`, which is Server-Component-only
 * and forwards the `Cookie` header by hand). From the browser, `fetch`
 * already attaches the `httpOnly` session cookie automatically for
 * same-origin requests — and every path here MUST be a relative URL
 * (`/api/...`), never an absolute `http://localhost:4000/...` one, so it
 * stays same-origin through the `next.config.ts` rewrite from Hito 6 (see
 * that file's comment: this is what makes the cookie flow with zero
 * CORS/cross-site-cookie configuration). `credentials` is deliberately
 * left at the browser default (`"same-origin"`), which already includes
 * the cookie for a same-origin request — no override needed.
 *
 * Parses every response through the shared `ApiResponse<T>` envelope
 * (`@core-reservas/types`) exactly once, here, so no screen re-implements
 * envelope unwrapping or error-shape parsing.
 */

/**
 * Thrown for any non-2xx response (or a 2xx body with `success: false`,
 * which `apps/api` never actually sends, but is handled defensively).
 * Carries the HTTP status and the `ApiErrorResponse.error.code` from
 * `apps/api/src/errors/domain-error.ts` (`"VALIDATION_ERROR"`,
 * `"UNAUTHORIZED"`, `"FORBIDDEN"`, `"NOT_FOUND"`, `"CONFLICT"`,
 * `"INTERNAL_ERROR"`) so callers can branch on it without parsing
 * `message` strings.
 */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
  }
}

/** Type guard so screens can narrow a `catch (err: unknown)` without an
 * `instanceof` import elsewhere. */
export function isApiRequestError(err: unknown): err is ApiRequestError {
  return err instanceof ApiRequestError;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiRequestError(0, "NETWORK_ERROR", "No se pudo contactar con el servidor.");
  }

  // `DELETE`/soft-delete-style responses always carry a JSON body here
  // (see `resource.controller.ts#softDeleteResource` /
  // `service.controller.ts#softDeleteService` — they return the updated
  // entity, never `204 No Content`), so unconditionally parsing JSON is
  // safe for every verb this client exposes.
  let body: ApiResponse<T>;
  try {
    body = (await res.json()) as ApiResponse<T>;
  } catch {
    throw new ApiRequestError(res.status, "UNKNOWN", "Respuesta inesperada del servidor.");
  }

  if (!body.success) {
    throw new ApiRequestError(res.status, body.error.code, body.error.message);
  }

  return body.data;
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>(path, { method: "GET" });
}

export function apiPost<T>(path: string, payload: unknown): Promise<T> {
  return request<T>(path, { method: "POST", body: JSON.stringify(payload) });
}

export function apiPatch<T>(path: string, payload: unknown): Promise<T> {
  return request<T>(path, { method: "PATCH", body: JSON.stringify(payload) });
}

export function apiPut<T>(path: string, payload: unknown): Promise<T> {
  return request<T>(path, { method: "PUT", body: JSON.stringify(payload) });
}

export function apiDelete<T>(path: string): Promise<T> {
  return request<T>(path, { method: "DELETE" });
}

/**
 * Hito 25c (F8): sends one image to `POST /api/uploads/images` as its raw bytes (its own `Content-Type`, not JSON)
 * and returns the public URL the API stored it under. Same envelope and errors as every other call.
 */
export function apiUploadImage(file: Blob): Promise<{ url: string }> {
  return request<{ url: string }>("/api/uploads/images", { method: "POST", headers: { "Content-Type": file.type }, body: file });
}
