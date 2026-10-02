/**
 * @core-reservas/types
 *
 * Shared, business-agnostic TypeScript types consumed by both `apps/web`
 * and `apps/api`. These mirror the domain entities declared in
 * `prisma/schema.prisma` (Tenant, User, Resource, Service, Booking).
 *
 * Rules (see root CLAUDE.md, section 2):
 * - Only the mandatory generic entity names are used here. Niche/vertical
 *   terminology (e.g. "paciente", "corte", "doctor", "mesa") is forbidden.
 * - This package intentionally stays minimal at this stage (Hito 1). It
 *   will grow as controllers/services/repositories need shared contracts.
 */

/** Mirrors the `BookingStatus` enum in prisma/schema.prisma. */
export type BookingStatus = "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED";

/**
 * Name of the `httpOnly` Operator session cookie (Hito 5, moved here in
 * Hito 6). Single source of truth shared by `apps/api`
 * (`utils/cookies.ts` sets/reads it) and `apps/web` (`proxy.ts` checks only
 * for its *presence*, never verifies the JWT — see `docs/hitos/06_dashboard_skeleton.md`).
 */
export const SESSION_COOKIE_NAME = "core_reservas_session";

/** Mirrors the `OperatorRole` enum in prisma/schema.prisma (Hito 5). */
export type OperatorRole = "TENANT_ADMIN" | "TENANT_STAFF";

/**
 * The decoded shape of a verified Operator session JWT, as populated onto
 * `req.auth` by `apps/api/src/middleware/authenticate.ts`. Never includes
 * `passwordHash` or any other sensitive `Operator` field.
 */
export interface AuthenticatedOperator {
  operatorId: string;
  tenantId: string;
  role: OperatorRole;
}

/**
 * Per-tenant visual configuration, injected via env vars / Tenant JSON
 * config rather than hardcoded (see root CLAUDE.md, section 2).
 */
export interface TenantBranding {
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
}

/** Standardized HTTP API envelope for successful responses. */
export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

/** Standardized HTTP API envelope for error responses. */
export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
  };
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

/**
 * Theme-palette keys a CRM `Tag.colorKey` may hold (Hito 20). Shared so the
 * API validates exactly what `apps/web/lib/crm-format.ts` can render; each
 * key maps to an existing theme token, never to a raw color.
 */
export const CRM_TAG_COLOR_KEYS = ["neutral", "brand", "success", "warning", "danger", "info"] as const;
export type CrmTagColorKey = (typeof CRM_TAG_COLOR_KEYS)[number];
