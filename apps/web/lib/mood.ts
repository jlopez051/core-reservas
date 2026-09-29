/**
 * The 3 visual "Moods" a tenant can pick for its Dashboard (Hito 17a,
 * `docs/hitos/16a_design_blueprint.md` section 4 / `docs/hitos/16c_dev_technical_feasibility.md`
 * section 1-2). A Mood changes typographic character (within the ALREADY
 * installed Geist/Geist Mono — see `app/globals.css`, no new/self-hosted
 * fonts in this phase), the radius scale (plus asymmetric per-corner tokens
 * for "artesanal"), the spacing/density scale, and motion timing. It NEVER
 * changes color — `lib/contrast.ts#getAccessibleBrandColors` still derives
 * 100% of the brand color from `Tenant.primaryColor`, per Mood or not
 * ("el Mood decide la forma, el Tenant decide siempre el color", `16a` §4.2).
 *
 * Storage: `Tenant.configJson.mood` — NOT a real column (no migration, see
 * `apps/api/src/services/tenant.service.ts#updateTenantBranding`). Kept in
 * sync BY HAND with `apps/api/src/validation/tenant.rules.ts#MOOD_VALUES`:
 * `apps/web` and `apps/api` deliberately don't share runtime code (same rule
 * already documented in `apps/api/CLAUDE.md` for
 * `business-hours.rules.ts`/`apps/web/lib/business-hours.ts`).
 */
export const MOOD_VALUES = ["contemporaneo", "editorial", "artesanal"] as const;

export type Mood = (typeof MOOD_VALUES)[number];

export const DEFAULT_MOOD: Mood = "contemporaneo";

/** Copy shown in the `/settings` selector — agnostic of business niche
 * (root `CLAUDE.md` section 2), per the CEO's explicit instruction in `16`
 * §5 that the sector→Mood mapping from `16a`'s design table must never leak
 * into tenant-facing copy. */
export const MOOD_LABELS: Record<Mood, { name: string; description: string }> = {
  contemporaneo: {
    name: "Contemporáneo",
    description: "Preciso y directo. Radios pequeños, ritmo compacto, movimiento rápido.",
  },
  editorial: {
    name: "Editorial",
    description: "Pausado y aireado. Radios grandes, más espacio en blanco, movimiento suave.",
  },
  artesanal: {
    name: "Artesanal",
    description: "Cálido y con carácter. Esquinas asimétricas, densidad media, un punto de rebote.",
  },
};

function isMood(value: string): value is Mood {
  return (MOOD_VALUES as readonly string[]).includes(value);
}

/**
 * Validates and narrows an UNTRUSTED `Tenant.configJson` (Prisma types it
 * `Json | null` → `unknown` on this side, see `types/tenant.ts`) down to a
 * real `Mood`, defaulting to `DEFAULT_MOOD` for anything malformed, absent,
 * or unrecognized — so a tenant that never picked a Mood (or one saved by a
 * future incompatible version) never regresses visually. Same
 * "never `as Mood` without checking" discipline as
 * `lib/calendar-range.ts#parseBusinessHours` and `lib/business-hours.ts`.
 */
export function parseMood(configJson: unknown): Mood {
  if (configJson === null || typeof configJson !== "object" || Array.isArray(configJson)) {
    return DEFAULT_MOOD;
  }
  const raw = (configJson as Record<string, unknown>).mood;
  if (typeof raw === "string" && isMood(raw)) {
    return raw;
  }
  return DEFAULT_MOOD;
}
