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
