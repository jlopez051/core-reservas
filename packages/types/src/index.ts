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
export const LANDING_SECTION_IDS = [
  "services",
  "products",
  "about",
  "highlights",
  "team",
  "gallery",
  "testimonials",
  "hours",
  "contact",
  "faq",
] as const;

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
    /** Hito 24a: the number customers can message on WhatsApp (`wa.me` link), in international format
     * (`+34 600 123 456`). Chosen by the tenant; never `Tenant.whatsappNumber` (the bot's number). */
    whatsapp: string | null;
    email: string | null;
    social: Array<{ network: LandingSocialNetwork; url: string }>;
  };
  faq: Array<{ question: string; answer: string }>;
  seo: { description: string | null };
  /** Hito 21d: short selling points ("Sin esperas", ...), rendered as their own section. */
  highlights: Array<{ title: string; text: string | null }>;
  /** Hito 21d: one-line description per `Service` (by id; ids no longer active are ignored when rendering). */
  serviceDescriptions: Array<{ serviceId: string; text: string }>;
  /** Hito 21d: role and portrait per `Resource` (by id; the `Resource` model has neither field).
   * Hito 23b: `bio`, the short introduction shown on the person's public page (`/{slug}/equipo/{id}`). */
  teamProfiles: Array<{ resourceId: string; role: string | null; photoUrl: string | null; bio: string | null }>;
  /** Hito 21d: customer quotes the tenant enters and answers for (never generated). */
  testimonials: Array<{ quote: string; author: string }>;
  /** Hito 24a: the business's own words for the page's fixed texts. Empty = the default wording. */
  wording: LandingWording;
  /** Hito 24b: the business's own look within closed, tested choices. `"mood"` = what its Mood does. */
  design: LandingDesign;
  /** Hito 24c. */
  announcement: LandingAnnouncement;
  /** Hito 24c. */
  heroActions: LandingHeroActions;
  /** Hito 24c: up to 3 own pages. */
  pages: LandingPageEntry[];
}

/** Hito 24b: curated title + text font pairs, independent of the Mood. `"mood"` = the Mood's own fonts. */
export const LANDING_FONT_PAIRS = ["mood", "clasica", "calida", "moderna", "solida", "contraste"] as const;
export type LandingFontPair = (typeof LANDING_FONT_PAIRS)[number];

/** Hito 24b: composition of the first screen. `"mood"` = the Mood's own (split or masthead). */
export const LANDING_HERO_VARIANTS = ["mood", "split", "masthead", "cover", "collage"] as const;
export type LandingHeroVariant = (typeof LANDING_HERO_VARIANTS)[number];

/** Hito 24b: how the services list is drawn. */
export const LANDING_SERVICES_LAYOUTS = ["mood", "table", "menu", "cards"] as const;
export type LandingServicesLayout = (typeof LANDING_SERVICES_LAYOUTS)[number];

/** Hito 24b: how the team is drawn. */
export const LANDING_TEAM_LAYOUTS = ["mood", "portraits", "row"] as const;
export type LandingTeamLayout = (typeof LANDING_TEAM_LAYOUTS)[number];

/** Hito 24b: background of a section: the page's, tinted with the brand colour, or a dark band of it. */
export const LANDING_SECTION_TONES = ["plain", "tint", "inverse"] as const;
export type LandingSectionTone = (typeof LANDING_SECTION_TONES)[number];

/** Hito 24c: what the hero's main and second buttons do. Contact actions need the matching public number. */
export const LANDING_HERO_PRIMARY_ACTIONS = ["book", "whatsapp", "call"] as const;
export type LandingHeroPrimaryAction = (typeof LANDING_HERO_PRIMARY_ACTIONS)[number];
export const LANDING_HERO_SECONDARY_ACTIONS = ["services", "book", "whatsapp", "call", "none"] as const;
export type LandingHeroSecondaryAction = (typeof LANDING_HERO_SECONDARY_ACTIONS)[number];

export interface LandingHeroActions {
  primary: LandingHeroPrimaryAction;
  secondary: LandingHeroSecondaryAction;
  /** Hito 25b (F6): show "Próxima hora para reservar: ..." under the buttons, computed in the visitor's browser. */
  showNextSlot: boolean;
}

/** Hito 24c: one-line notice above the navigation ("Cerrado del 10 al 20 de agosto"). */
export interface LandingAnnouncement {
  text: string | null;
  /** Last day it is shown (`YYYY-MM-DD`, in the tenant's timezone). `null` = until removed. */
  endsOn: string | null;
}

/** Hito 24c: a page of the business's own, at `/{slug}/p/{slug}`. Plain text: blank lines split paragraphs,
 * `## ` starts a subheading and `- ` a list item. */
export interface LandingPageEntry {
  slug: string;
  title: string;
  body: string;
  /** Also linked from the top navigation (the footer always links it). */
  inNav: boolean;
}

export interface LandingDesign {
  fontPair: LandingFontPair;
  hero: LandingHeroVariant;
  servicesLayout: LandingServicesLayout;
  teamLayout: LandingTeamLayout;
  /** At most one entry per section id; a section without one is `"plain"`. */
  sectionTones: Array<{ id: LandingSectionId; tone: LandingSectionTone }>;
}

/**
 * Hito 24a: texts of the landing the tenant may rename, so two businesses do not read the same
 * "Servicios" / "Reservar". Each entry is optional; a section without one keeps its default title.
 */
export interface LandingWording {
  /** Main call to action of the page ("Pedir cita"), `null` = the default. */
  bookLabel: string | null;
  /** At most one title per section id. */
  sectionTitles: Array<{ id: LandingSectionId; title: string }>;
}

/**
 * Legal identity of the business, stored in `Tenant.configJson.legal` (Hito 22a).
 * Feeds the data-protection notice of the public portal: the business is the
 * data controller of its customers' data. Every field is optional; the portal
 * falls back to the business name and the landing contact when one is missing.
 */
export interface TenantLegalInfo {
  /** Registered company or sole-trader name ("razón social"). */
  legalName: string | null;
  /** Tax id (NIF/CIF in Spain, RFC/RUT/CUIT elsewhere). */
  taxId: string | null;
  address: string | null;
  /** Where customers send data-protection requests. */
  contactEmail: string | null;
}

/**
 * One period the whole business is closed (Hito 25a, F7): holidays, a refurbishment, a local festivity.
 * Stored in `Tenant.configJson.closures`. Dates are `YYYY-MM-DD` on the business's own calendar, both
 * inclusive. The public portal offers no slot on those days and the API rejects public requests for them;
 * the panel may still book (same split as the opening hours).
 */
export interface BusinessClosure {
  startsOn: string;
  endsOn: string;
  /** Optional reason shown to customers ("Vacaciones de verano"). */
  label: string | null;
}

/**
 * Theme-palette keys a CRM `Tag.colorKey` may hold (Hito 20). Shared so the
 * API validates exactly what `apps/web/lib/crm-format.ts` can render; each
 * key maps to an existing theme token, never to a raw color.
 */
export const CRM_TAG_COLOR_KEYS = ["neutral", "brand", "success", "warning", "danger", "info"] as const;
export type CrmTagColorKey = (typeof CRM_TAG_COLOR_KEYS)[number];

/** Why a customer can no longer cancel from their booking link (Hito 22a). */
export type CustomerCancelBlockReason = "NOT_ACTIVE" | "TOO_LATE";

/**
 * `GET /api/public/bookings/:token` response (Hito 22a): what the customer sees
 * on `/{slug}/reserva/{token}`. No phone, email or customer name; whoever holds
 * the link sees only the booking itself. Dates are ISO 8601 strings.
 */
export interface ManagedBookingDto {
  tenant: { slug: string; name: string; timezone: string };
  status: BookingStatus;
  serviceName: string;
  resourceName: string;
  startTime: string;
  endTime: string;
  cancel: { allowed: boolean; reason: CustomerCancelBlockReason | null; deadline: string };
  /** The business's public phone from its published landing, shown when cancelling is no longer possible. */
  businessPhone: string | null;
  /** Hito 26d: ids the portal needs to offer other times (both already public through the portal's own lists). */
  serviceId: string;
  resourceId: string;
  /** Hito 26d: the customer may pick another time. Same window as cancelling, and the resource and service still active. */
  reschedule: { allowed: boolean };
  /** WhatsApp fase 1: the customer currently receives this business's booking notices by WhatsApp (can opt out here). */
  whatsappNotices: boolean;
}

/**
 * `POST /api/public/bookings/:token/reschedule` response (Hito 26d): the moved
 * booking and its NEW link token (the token's expiry depends on the start time,
 * so the old link stops matching the booking's new date).
 */
export interface ManagedBookingRescheduleResult {
  booking: ManagedBookingDto;
  manageToken: string;
}

/**
 * `POST /api/public/tenants/:slug/bookings` response (Hito 8 + Hito 22a):
 * the status and the token of the customer's booking link. The honeypot
 * returns the same shape with a token for a booking that does not exist.
 */
export interface PublicBookingResult {
  status: BookingStatus;
  manageToken: string;
}

/** One occupied interval of a resource (ISO 8601). Never says why: a booking and a time off look the same. */
export interface BusyInterval {
  start: string;
  end: string;
}

/**
 * `GET /api/public/tenants/:slug/availability?resourceId=&date=YYYY-MM-DD` response (Hito 22a): what is
 * already taken for that resource around that local day (active bookings and time off). The portal removes
 * the slots that overlap it. Intervals may extend outside the day; callers only test for overlap.
 */
export interface PublicAvailabilityDto {
  resourceId: string;
  date: string;
  busy: BusyInterval[];
}

/**
 * WhatsApp settings of a business as its admin sees them (`GET/PATCH /api/tenants/:id/whatsapp`, WhatsApp fase 1,
 * PR 3). Never carries Meta's number id or the platform token: only whether they exist.
 */
export interface TenantWhatsAppSettingsDto {
  /** The business turned WhatsApp notices on. */
  enabled: boolean;
  /** Calling code (digits, no `+`) for customer phones typed without one, e.g. `34`. */
  countryCode: string | null;
  /** The platform connected a sending number for this business (`configJson.whatsapp.phoneNumberId`). */
  numberConnected: boolean;
  /** The platform has its Meta token set; without it nothing goes out by WhatsApp. */
  platformReady: boolean;
}
