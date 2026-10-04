/**
 * Pure, framework-agnostic validation rules for the `Tenant` domain entity.
 *
 * These are shared by the Zod request DTO schemas (`src/schemas/tenant.schema.ts`,
 * fast-fail HTTP-layer validation) and by `tenant.service.ts` (defense in
 * depth: the service enforces the same business rules for any caller, not
 * only HTTP requests that went through Zod first).
 */

/** Matches lowercase, URL-safe slugs: alphanumeric segments joined by single
 * hyphens (no leading/trailing/duplicate hyphens, no uppercase). */
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Root-level static path segments that already exist under `apps/web/app/`
 * (Hito 8, Fase 3 — public portal at `core-reservas.com/{slug}`).
 *
 * Next.js App Router resolves a static route ahead of a same-level dynamic
 * one regardless of route group, so a `Tenant.slug` equal to any of these
 * would make that tenant's public portal (`/{slug}`) permanently
 * unreachable — Next.js would always serve the dashboard page instead,
 * silently, with no error surfaced to anyone until the affected business
 * reports it (see `docs/hitos/cto-memo-hito8-fase3-frontend-location.md`,
 * "Riesgo 2"). Rejecting these at the data layer, rather than relying on
 * routing alone, is the CTO-approved fix: it's the one source of truth
 * that stays correct even if the frontend implementation changes.
 *
 * KEEP IN SYNC with the static root segments under `apps/web/app/` — any
 * new root-level dashboard route must be added here in the same PR (see
 * `apps/web/CLAUDE.md`, which carries the mirror-image instruction to keep
 * `apps/web/proxy.ts`'s allowlist in sync with `apps/web/app/(dashboard)/`).
 */
export const RESERVED_TENANT_SLUGS = [
  "login",
  "clients",
  "finanzas",
  "products",
  "resources",
  "services",
  "settings",
  "team",
  "api",
  "public",
] as const;

export function isReservedSlug(slug: string): boolean {
  return (RESERVED_TENANT_SLUGS as readonly string[]).includes(slug.toLowerCase());
}

/** Matches 3- or 6-digit CSS hex colors, e.g. `#fff` or `#1a2b3c`. */
const HEX_COLOR_PATTERN = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** Matches `HH:mm` 24h times, e.g. `09:00` or `21:30`. */
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export function isUrlSafeSlug(slug: string): boolean {
  return SLUG_PATTERN.test(slug);
}

export function isValidHexColor(color: string): boolean {
  return HEX_COLOR_PATTERN.test(color);
}

/** Matches a 3-letter uppercase ISO 4217 currency code shape, e.g. `EUR` or
 * `USD`. Same lightweight approach as {@link isValidHexColor}: a structural
 * format check, not a lookup against the real ISO 4217 currency list — see
 * root CLAUDE.md, section 5. */
const CURRENCY_CODE_PATTERN = /^[A-Z]{3}$/;

export function isValidCurrencyCode(currencyCode: string): boolean {
  return CURRENCY_CODE_PATTERN.test(currencyCode);
}

/**
 * The 3 visual "Moods" a tenant can pick for its dashboard (Hito 17a,
 * `docs/hitos/16a_design_blueprint.md` section 4 / `docs/hitos/16c_dev_technical_feasibility.md`
 * section 2). Stored inside `Tenant.configJson.mood` — NOT a real column, no
 * migration (see `tenant.service.ts#updateTenantBranding`) — so this is a
 * plain string union re-checked here for defense in depth, mirroring the
 * `isValidCurrencyCode` shape-check pattern above. Kept in sync BY HAND with
 * `apps/web/lib/mood.ts#MOOD_VALUES` (the two apps don't share runtime code,
 * same rule already documented in `apps/api/CLAUDE.md` for
 * `business-hours.rules.ts`/`apps/web/lib/business-hours.ts`).
 */
export const MOOD_VALUES = ["contemporaneo", "editorial"] as const;
export type Mood = (typeof MOOD_VALUES)[number];

export function isValidMood(value: string): value is Mood {
  return (MOOD_VALUES as readonly string[]).includes(value);
}

/** Mood a tenant gets when `configJson.mood` is absent or invalid. Same value as `apps/web/lib/mood.ts#DEFAULT_MOOD`. */
export const DEFAULT_MOOD: Mood = "contemporaneo";

/**
 * Extracts ONLY the Mood from an untrusted `Tenant.configJson` (Hito 20a), so the public
 * portal DTO can carry it without ever exposing `configJson` itself. Anything malformed,
 * absent or unrecognized falls back to {@link DEFAULT_MOOD}.
 *
 * @param configJson raw `Tenant.configJson` (`Prisma.JsonValue | null`, never trusted)
 * @returns a valid {@link Mood}
 */
export function resolveMoodFromConfigJson(configJson: unknown): Mood {
  if (configJson === null || typeof configJson !== "object" || Array.isArray(configJson)) {
    return DEFAULT_MOOD;
  }
  const raw = (configJson as Record<string, unknown>).mood;
  return typeof raw === "string" && isValidMood(raw) ? raw : DEFAULT_MOOD;
}

/**
 * Background colours a tenant can pick on top of its Mood (Hito 21f). Stored in
 * `Tenant.configJson.theme` (no column, no migration); `null` means "the Mood's own background".
 * `dashboardBackground` paints the private dashboard, `siteBackground` the public pages
 * (landing, booking funnel, privacy notice, manage-booking page).
 */
export interface TenantTheme {
  dashboardBackground: string | null;
  siteBackground: string | null;
}

export const DEFAULT_TENANT_THEME: TenantTheme = { dashboardBackground: null, siteBackground: null };

/**
 * Reads {@link TenantTheme} from an untrusted `Tenant.configJson`. Each colour is kept only when it is a
 * valid hex colour ({@link isValidHexColor}); anything else falls back to `null`.
 *
 * @param configJson raw `Tenant.configJson` (`Prisma.JsonValue | null`, never trusted)
 * @returns the stored theme, with invalid or missing colours as `null`
 */
export function resolveThemeFromConfigJson(configJson: unknown): TenantTheme {
  if (configJson === null || typeof configJson !== "object" || Array.isArray(configJson)) {
    return { ...DEFAULT_TENANT_THEME };
  }
  const raw = (configJson as Record<string, unknown>).theme;
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_TENANT_THEME };
  }
  const theme = raw as Record<string, unknown>;
  const color = (value: unknown): string | null => (typeof value === "string" && isValidHexColor(value) ? value : null);
  return { dashboardBackground: color(theme.dashboardBackground), siteBackground: color(theme.siteBackground) };
}

/**
 * Basic shape check for `Tenant.businessHours`.
 *
 * Expected shape: a plain object keyed by weekday (`mon`..`sun`, all
 * optional), where each value is either `null` (closed that day) or
 * `{ open: "HH:mm", close: "HH:mm" }`. This is intentionally a basic
 * structural check, not a full domain model (see root CLAUDE.md, section 5).
 */
export function isValidBusinessHoursShape(value: unknown): boolean {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  return Object.entries(value as Record<string, unknown>).every(([day, hours]) => {
    if (!WEEKDAYS.includes(day as (typeof WEEKDAYS)[number])) {
      return false;
    }
    if (hours === null) {
      return true;
    }
    if (typeof hours !== "object" || Array.isArray(hours)) {
      return false;
    }
    const { open, close } = hours as Record<string, unknown>;
    return typeof open === "string" && typeof close === "string" && TIME_PATTERN.test(open) && TIME_PATTERN.test(close);
  });
}

/**
 * Every open day of `hours` closes after it opens (Hito 26b). Assumes
 * {@link isValidBusinessHoursShape} already passed. `HH:mm` strings compare
 * correctly as text.
 */
export function hasOpenBeforeClose(hours: Record<string, { open: string; close: string } | null>): boolean {
  return Object.values(hours).every((window) => window === null || window.open < window.close);
}

/** WhatsApp/phone of the business as typed by the admin: digits, spaces and one leading `+`, 6 to 15 digits. */
export function isValidBusinessPhone(value: string): boolean {
  if (!/^\+?[\d ]+$/.test(value)) return false;
  const digits = value.replace(/\D/g, "").length;
  return digits >= 6 && digits <= 15;
}
