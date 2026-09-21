/**
 * Class fragments shared by the portal's controls (Hito 12 M5, `10a` R4/R7). Kept as
 * complete literal strings (Tailwind only generates classes it can read verbatim).
 */

/**
 * Keyboard focus (`10a` A2/A5/R4): a 2px solid `--ink` OUTLINE with a 2px offset, never a
 * `box-shadow`/`ring` (a shadow vanishes in Windows forced-colors/high-contrast mode; an
 * outline does not). The offset makes the contrast be measured against the SURFACE, not against
 * the control's own fill (ink on a navy button would be ~1:1; ink on the surface is 18.6:1).
 * Same recipe as the shared `components/ui/button.tsx`.
 */
export const FOCUS_OUTLINE =
  "focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ink";

/**
 * Hover tint of a control (`10a` R7): an 8% mix of the tenant's brand colour into the surface,
 * derived from the existing tokens (no new hex, no alpha-on-brand border that vanishes with pale
 * brand colours). Text on it stays `--ink`/`--ink-muted` (>= 4.87:1 even with a black brand).
 * `hover:` only applies on devices that can hover (Tailwind v4).
 */
export const HOVER_TINT = "hover:bg-[color-mix(in_oklab,var(--brand-primary)_8%,var(--surface))]";

/** Horizontal page gutters and the 960px container of `10a` 3.1 (16px mobile, 24px from 640px). */
export const PAGE_CONTAINER = "mx-auto w-full max-w-[960px] px-4 sm:px-6";
