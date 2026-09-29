"use client";

import { useRef, useState, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import type { PublicTenantDto } from "@/types/public";

/**
 * Left half of the desktop-wide split-screen portal (Hito 18, `docs/hitos/16a_design_blueprint.md`
 * §2, `docs/hitos/16b_marketing_cro_review.md` §1.2-1.3/§4). Rendered by
 * `app/(public)/[slug]/page.tsx` ONLY inside the `min-[1440px]:flex` wrapper — see that file's doc
 * comment for the exact breakpoint math (why 1440, not the `≥1280px` `16a` §2.1 used as a rough
 * example). This whole panel is `aria-hidden` (see the class-level note below): the tenant's name is
 * ALWAYS accessible as real text elsewhere (the header's identity strip, unchanged, and the H1 on the
 * form side, unchanged) — this panel is ambience, never the only way to read anything, the same rule
 * `16a` §2.3 states for a real photo ("la foto es ambiente, no portador de información crítica")
 * extended here to the typographic fallback too (Developers' own extension of that rule — `16a` only
 * wrote it for photos; the same reasoning applies verbatim to decorative display type).
 *
 * Three renders, chosen by what data exists — never a generic gradient, never an invented monogram
 * (`16a` §2.3, non-negotiable):
 * 1. `tenant.coverImageUrl` set AND loads → the real photo, full-bleed, `object-cover`, with a
 *    low-opacity brand veil (`color-mix` with `--brand-primary`, never a black gradient).
 * 2. No cover image (or it fails to load) but `tenant.logoUrl` set → the typographic name
 *    composition (see below) with the logo centred above it, capped at its OWN native resolution
 *    (never upscaled — `16a` §2.3's "el logo nunca se escala por encima de su resolución nativa").
 * 3. Neither → the typographic name composition alone. (Hito 18, closing task: `GET
 *    /api/public/tenants/:slug` now sends `coverImageUrl` — see `types/public.ts`'s doc comment —
 *    so branch 1 is reachable in production for any tenant that sets it; this is the fallback for
 *    tenants that never set one.)
 *
 * **Weight ceiling (16b §1.3/§4, "el H1 + CTA de la derecha debe seguir siendo, medido, el elemento
 * de mayor peso de toda la composición")**: satisfied by making the typographic name (a) `aria-hidden`
 * (decorative, not competing for the accessible reading order at all), (b) a LOWER font-weight than
 * the form column's H1 (`--font-mood-heading-weight`, 500-600 depending on Mood, vs. the H1's fixed
 * `font-bold`/700 in `portal-header.tsx#PortalIntro`), and (c) rendered at reduced opacity
 * (`text-ink/75`) so it reads as ambient texture, never a second headline shouting at the same volume
 * as the real one.
 *
 * **60+ character name rule (16b §1.3, extending `10a`'s existing rule for the 44-56px identity strip
 * to this much bigger surface)**: `line-clamp` + `break-words` cap the name at a fixed number of
 * lines regardless of length — a very long name is truncated visually here (never in the H1, which is
 * untouched and never truncates), which is acceptable because this panel is decorative and the H1
 * always carries the full name as real, accessible text.
 *
 * **Mood typography (`--font-mood-heading*`)**: consumed via `var(..., fallback)` so this works
 * whether or not a future hito ever sets `data-mood` on the portal. Verified in this hito (see `18c`):
 * the portal does NOT carry `data-mood` today (`app/(dashboard)/layout.tsx` is the only place that
 * sets it, deliberately, per `apps/web/CLAUDE.md`'s Mood engine section) — so today this always
 * resolves to the fallback, `--font-geist-sans`, matching the rest of the portal's typography exactly.
 */
export function PortalCoverPanel({ tenant, className }: { tenant: PublicTenantDto; className?: string }) {
  const [imageFailed, setImageFailed] = useState(false);
  const hasCoverImage = Boolean(tenant.coverImageUrl) && !imageFailed;

  return (
    <div
      // Decorative only (see class doc comment): the tenant's name/identity is always available as
      // real text via the header strip and the H1, both unchanged by this hito.
      aria-hidden="true"
      className={cn(
        "relative overflow-hidden bg-[color-mix(in_oklab,var(--brand-primary)_14%,var(--surface))]",
        className,
      )}
    >
      {hasCoverImage ? (
        <CoverImage url={tenant.coverImageUrl as string} onError={() => setImageFailed(true)} />
      ) : (
        <TypographicFallback tenant={tenant} />
      )}
    </div>
  );
}

/** Real cover photo, full-bleed. Falls back (via `onError`) to the typographic composition if the URL
 * 404s or the host is unreachable — same "fails closed to the safe default" pattern as
 * `portal-header.tsx#TenantLogo`, including the pre-hydration error check (the `<img>` starts loading
 * server-side before React attaches the `onError` handler, so a `ref` callback double-checks
 * `naturalWidth === 0` once mounted). No text is ever overlaid on the photo (`16a` §2.3: a photo's
 * contrast is unpredictable, so it must never be the only way to read the tenant's name — it isn't,
 * here, because no name is drawn on it at all). */
function CoverImage({ url, onError }: { url: string; onError: () => void }) {
  const failedRef = useRef(false);

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary per-tenant external URL, same pattern as portal-header.tsx#TenantLogo */}
      <img
        src={url}
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
        onError={onError}
        ref={(img) => {
          if (img && !failedRef.current && img.complete && img.naturalWidth === 0) {
            failedRef.current = true;
            onError();
          }
        }}
      />
      {/* Brand veil (16a §2.3): a low-opacity tint of the tenant's brand colour, never a generic
          black gradient — ties the photo to the tenant's identity even though no text sits on it. */}
      <div
        className="absolute inset-0"
        style={{ backgroundColor: "color-mix(in oklab, var(--brand-primary) 20%, transparent)" }}
      />
    </>
  );
}

/** Same 60+ character threshold `10a`/`10b` already use for the identity strip's resilience rule,
 * extended here per `16b` §1.3 to this much larger typographic surface: a longer name gets a smaller
 * clamp (more lines, smaller ceiling size) so it degrades gracefully instead of overflowing or
 * dominating the panel. */
const LONG_NAME_THRESHOLD = 60;

/** Ceiling in px for the logo's DISPLAY size on this panel (16a §2.3: "a una escala mucho mayor que
 * los 48px del recibo" — deliberately much bigger than the header's 48px plate, but still bounded).
 * Achieved with ZERO JavaScript measuring: a plain `<img>` with no explicit `width`/`height` renders
 * at its own intrinsic size, and `max-width`/`max-height` only ever SHRINK an element that's bigger
 * than the ceiling — they never upscale one that's smaller. A 64×64px source logo therefore renders
 * at 64×64px here (never stretched to 220px), while a 2000×2000px source is capped down to 220×220px.
 * This is the exact "never scale above native resolution" rule `16a` §2.3 requires, verified in
 * browser (`18c`) with both a small and a large real logo. */
const LOGO_MAX_DISPLAY_PX = 220;

function TypographicFallback({ tenant }: { tenant: PublicTenantDto }) {
  const isLongName = tenant.name.length >= LONG_NAME_THRESHOLD;

  // Mood typography, consumed with a fallback (see the class-level doc comment: inert today, since
  // the portal never sets `data-mood`). `textTransform` needs a single targeted cast — `CSSProperties`
  // types it as a closed string union, but a CSS custom property reference is still a legal runtime
  // value for that property (never `any`, never a blanket cast of the whole style object).
  const nameStyle: CSSProperties = {
    fontFamily: "var(--font-mood-heading, var(--font-geist-sans))",
    fontWeight: "var(--font-mood-heading-weight, 500)",
    letterSpacing: "var(--font-mood-heading-tracking, -0.01em)",
    textTransform: "var(--font-mood-heading-transform, none)" as CSSProperties["textTransform"],
  };

  return (
    <div className="relative flex h-full flex-col items-start justify-end gap-6 p-10 lg:p-14">
      {tenant.logoUrl ? <LogoOverlay url={tenant.logoUrl} /> : null}
      <p
        className={cn(
          // Weight ceiling (see class doc comment): reduced opacity + a lower weight than the H1's
          // `font-bold` keeps this reading as ambience, not a competing headline.
          "text-ink/75 break-words",
          isLongName
            ? "line-clamp-5 text-[clamp(1.375rem,2.6vw,2.25rem)] leading-[1.15]"
            : "line-clamp-3 text-[clamp(1.75rem,3.4vw,3rem)] leading-[1.08]",
        )}
        style={nameStyle}
      >
        {tenant.name}
      </p>
    </div>
  );
}

/** Same fail-closed pattern as `portal-header.tsx#TenantLogo` (hides itself on error/pre-hydration
 * failure) — a broken logo here just leaves the typographic name alone, never a broken-image icon. */
function LogoOverlay({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  const failedRef = useRef(false);

  if (failed) {
    return null;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element -- arbitrary per-tenant external URL, same pattern as portal-header.tsx#TenantLogo
    <img
      src={url}
      alt=""
      className="relative z-10 h-auto w-auto object-contain"
      style={{ maxWidth: LOGO_MAX_DISPLAY_PX, maxHeight: LOGO_MAX_DISPLAY_PX }}
      onError={() => setFailed(true)}
      ref={(img) => {
        if (img && !failedRef.current && img.complete && img.naturalWidth === 0) {
          failedRef.current = true;
          setFailed(true);
        }
      }}
    />
  );
}
