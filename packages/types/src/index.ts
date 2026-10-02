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
export type BookingStatus = "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";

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
 * Hito 20d — per-tenant landing page (`docs/hitos/20d_landing_negocio_spec.md`).
 * Stored in `Tenant.configJson.landing` (no migration, same pattern as
 * `configJson.mood`). Every text is PLAIN text (rendered as React text, never
 * HTML/Markdown); every URL is `https://` only. Limits live in
 * `apps/api/src/validation/landing.rules.ts#LANDING_LIMITS`.
 */

/** The reorderable sections between the fixed hero (always first) and the
 * fixed footer (always last). Order of {@link LandingConfig.sections} is the
 * render order. */
export const LANDING_SECTION_IDS = ["services", "about", "team", "gallery", "hours", "contact", "faq"] as const;

export type LandingSectionId = (typeof LANDING_SECTION_IDS)[number];

/** Sections the tenant can reorder but never hide: the landing exists to
 * lead to a booking (services) and to say when the business is open (hours). */
export const LANDING_REQUIRED_SECTION_IDS: readonly LandingSectionId[] = ["services", "hours"];

export const LANDING_SOCIAL_NETWORKS = ["instagram", "facebook", "tiktok", "web"] as const;

export type LandingSocialNetwork = (typeof LANDING_SOCIAL_NETWORKS)[number];

export interface LandingSection {
  id: LandingSectionId;
  visible: boolean;
}

export interface LandingConfig {
  /** `false` = draft: `/{slug}` keeps showing the booking funnel and the public DTO sends `landing: null`. */
  enabled: boolean;
  /** Exactly one entry per {@link LANDING_SECTION_IDS} id, in render order. */
  sections: LandingSection[];
  hero: { headline: string | null; subheadline: string | null };
  about: { text: string; imageUrl: string | null } | null;
  gallery: Array<{ url: string; alt: string }>;
  contact: {
    address: string | null;
    mapsUrl: string | null;
    /** The business's PUBLIC contact phone, chosen by the tenant. Never `Tenant.whatsappNumber`. */
    phone: string | null;
    email: string | null;
    social: Array<{ network: LandingSocialNetwork; url: string }>;
  };
  faq: Array<{ question: string; answer: string }>;
  seo: { description: string | null };
}

/**
 * Theme-palette keys a CRM `Tag.colorKey` may hold (Hito 20). Shared so the
 * API validates exactly what `apps/web/lib/crm-format.ts` can render; each
 * key maps to an existing theme token, never to a raw color.
 */
export const CRM_TAG_COLOR_KEYS = ["neutral", "brand", "success", "warning", "danger", "info"] as const;
export type CrmTagColorKey = (typeof CRM_TAG_COLOR_KEYS)[number];
