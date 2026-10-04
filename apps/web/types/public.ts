import type { Mood } from "@/lib/mood";

/**
 * Hand-picked DTOs mirroring the JSON shapes the 4 public, unauthenticated
 * endpoints (Hito 8, Fases 1-2) actually return — see
 * `apps/api/src/controllers/public-tenant.controller.ts#PublicTenantDto`,
 * `public-resource.controller.ts#PublicResourceDto`,
 * `public-service.controller.ts#PublicServiceDto`, and
 * `@core-reservas/types#PublicBookingResult`.
 *
 * Deliberately NOT importing `@prisma/client` types into `apps/web` — same
 * "hand-picked, not 1:1" convention as `types/tenant.ts`/
 * `lib/api-server.ts#TenantBrandingInfo`. This file is the ONLY DTO source
 * for `app/(public)/[slug]/**` and `components/public/**` — it must never
 * import from a dashboard-only `types/*.ts` file or vice versa.
 */

import type { BusinessClosure, LandingConfig, TenantLegalInfo } from "@core-reservas/types";

export type {
  BusinessClosure,
  LandingAnnouncement,
  LandingConfig,
  LandingDesign,
  LandingHeroActions,
  LandingHeroPrimaryAction,
  LandingHeroSecondaryAction,
  LandingPageEntry,
  LandingSectionId,
  LandingSectionTone,
  TenantLegalInfo,
} from "@core-reservas/types";

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export type Weekday = (typeof WEEKDAYS)[number];

/** A single day's opening window, or `null` if the business is closed that
 * day. Mirrors `apps/api/src/validation/tenant.rules.ts#isValidBusinessHoursShape`. */
export interface BusinessHoursWindow {
  open: string;
  close: string;
}

/** `Tenant.businessHours` narrowed from the backend's `unknown` to the
 * actual runtime shape every tenant's data satisfies (enforced server-side
 * by `isValidBusinessHoursShape`). All 7 keys are optional — a tenant may
 * omit closed days entirely rather than setting them to `null`. */
export type PublicBusinessHours = Partial<Record<Weekday, BusinessHoursWindow | null>>;

/**
 * `GET /api/public/tenants/:slug` response shape (Hito 8, Fase 1).
 *
 * `coverImageUrl` (Hito 18, split-screen portal — `docs/hitos/18c_portal_splitscreen.md`)
 * was added here as a forward-compatible type ahead of the backend change, then wired for
 * real in `hito18-expose-cover-image`: `apps/api/src/controllers/public-tenant.controller.ts#getPublicTenant`
 * now puts it on the wire (its `PublicTenantDto` there gained the field, mapped straight from
 * `tenant.coverImageUrl`, same pattern as `logoUrl`; confirmed by reading that file, not assumed).
 * The field is therefore ALWAYS present on the response — `string` when the tenant has a cover
 * photo set, `null` (not omitted) otherwise — so it is required here, not optional; matches the
 * backend's `coverImageUrl: string | null` byte-for-byte (same name, same non-optionality, same
 * nullability). `PortalCoverPanel` can now render a tenant's real photo in production.
 */
export interface PublicTenantDto {
  slug: string;
  name: string;
  logoUrl: string | null;
  coverImageUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  timezone: string;
  businessHours: PublicBusinessHours;
  /** Hito 21f: background colour of the public pages; `null` = the Mood's own background. */
  siteBackground: string | null;
  /** Hito 20a: the tenant's validated Mood (`apps/api` derives it from `configJson.mood`, never sends `configJson`). */
  mood: Mood;
  /** Hito 20d: the PUBLISHED landing page, or `null` (never set up, or unpublished draft). */
  landing: LandingConfig | null;
  /** Hito 22a: the business's legal identity for the data-protection notice (fields may be `null`). */
  legal: TenantLegalInfo;
  /** Hito 25a (F7): the periods the business is closed, ongoing or ahead (`[]` when none). */
  closures: BusinessClosure[];
  /** WhatsApp fase 1: the business sends booking notices by WhatsApp; step 3 offers the consent box only then. */
  whatsappNotices: boolean;
}

/** `GET /api/public/tenants/:slug/resources` element shape. */
export interface PublicResourceDto {
  id: string;
  name: string;
  /** Hito 21c: services it offers; `null` = every service. */
  serviceIds: string[] | null;
  /** Hito 21c: its bookable hours (business ∩ own, computed by the API); `null` = the business hours. */
  workingHours: PublicBusinessHours | null;
}

/** `GET /api/public/tenants/:slug/services` element shape. `price` is
 * Prisma's `Decimal`, serialized by its own `toJSON` to a numeric string —
 * never a `number` on the wire, see `public-service.controller.ts`'s doc
 * comment. */
export interface PublicServiceDto {
  id: string;
  name: string;
  durationMin: number;
  price: string;
  /** Hito 23b: the service's own description and photo (`Service.description`/`imageUrl`). `null` when unset;
   * `lib/public-api.ts` also maps an older API that omits them to `null`. */
  description: string | null;
  imageUrl: string | null;
}

/** `GET /api/public/tenants/:slug/products` element shape (Hito 23b). Active products only; `price` is a
 * numeric string like services. Never carries sales or figures. */
export interface PublicProductDto {
  id: string;
  name: string;
  description: string | null;
  price: string;
  imageUrl: string | null;
}

/** `POST /api/public/tenants/:slug/bookings` success response (`{status, manageToken}`, Hito 22a) and
 * `GET /api/public/bookings/:token` (the customer's booking link): shared with `apps/api`. */
export type { ManagedBookingDto, ManagedBookingRescheduleResult, PublicBookingResult } from "@core-reservas/types";

/** Request body shape for `POST /api/public/tenants/:slug/bookings`,
 * mirroring `apps/api/src/schemas/public-booking.schema.ts#createPublicBookingSchema`
 * exactly (`.strict()` on the server — any extra field is a `400`). */
export interface CreatePublicBookingRequest {
  name: string;
  phoneNumber: string;
  resourceId: string;
  serviceId: string;
  startTime: string;
  /** Hito 9, Fase B — third, OPTIONAL datum (`createPublicBookingSchema.email`,
   * `z.string().email().optional()`): the key must be OMITTED entirely when
   * the customer leaves the field blank — an empty string would fail the
   * server's email validation with `400`, unlike an absent key. Keeps the
   * portal's "solo 2 datos" promise intact (`09b` section 0.2). */
  email?: string;
  /** Hito 20f (A3): optional marketing opt-in. Sent only as `true` when the
   * customer ticked the box; omitted otherwise (never withdraws consent). */
  marketingConsent?: boolean;
  /** WhatsApp fase 1: optional WhatsApp notices opt-in. Sent only as `true`
   * when the customer ticked the box; omitted otherwise (never withdraws it). */
  whatsappConsent?: boolean;
  /** Honeypot — must always be sent, always empty for a real human
   * submission (hidden field, never touched). See
   * `components/public/honeypot-field.tsx`. */
  website: string;
}
