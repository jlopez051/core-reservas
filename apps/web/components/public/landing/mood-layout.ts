import type { Mood } from "@/lib/mood";

/**
 * Per-Mood COMPOSITION of the landing (Hito 20d on top of Hito 20a's Moods): not only tokens, but where the
 * hero text sits, how big it is, and how services are laid out. Same three directions as the funnel pieces in
 * `components/public/moods/` (Contemporáneo precise and dense, Editorial airy and centred, Artesanal a solid
 * brand block with the asymmetric corner). Typed `Record<Mood, ...>` so a new Mood without a landing layout
 * does not compile. Class strings are complete literals (Tailwind only generates what it reads verbatim).
 */
export interface LandingMoodLayout {
  /** Wrapper of the hero text block (below the cover). */
  hero: string;
  /** `true` = the hero text sits on a solid brand block (`--brand-primary` / `--brand-on-primary`). */
  heroOnBrand: boolean;
  heroTitle: string;
  heroHeadline: string;
  heroSubheadline: string;
  /** Inner container of every middle section. */
  section: string;
  sectionTitle: string;
  /** `<ul>` of services. */
  servicesList: string;
  /** Each service link. */
  serviceItem: string;
}

const ASYM = "rounded-[var(--radius-corner-accent)_var(--radius)_var(--radius)_var(--radius)]";

export const LANDING_MOOD_LAYOUTS: Record<Mood, LandingMoodLayout> = {
  contemporaneo: {
    hero: "py-8 lg:py-12",
    heroOnBrand: false,
    heroTitle: "text-3xl leading-tight lg:text-4xl",
    heroHeadline: "mt-4 text-xl leading-snug lg:text-2xl",
    heroSubheadline: "mt-2 max-w-2xl text-base text-ink-muted",
    section: "",
    sectionTitle: "text-xl leading-tight lg:text-2xl",
    servicesList: "grid gap-3 sm:grid-cols-2",
    serviceItem: "rounded-lg border border-border-strong bg-surface px-4 py-3",
  },
  editorial: {
    hero: "py-12 text-center lg:py-20 [&_.landing-hero-row]:justify-center [&_.landing-hero-cta]:mx-auto",
    heroOnBrand: false,
    heroTitle: "text-4xl leading-[1.1] lg:text-6xl",
    heroHeadline: "mx-auto mt-6 max-w-2xl text-xl leading-snug lg:text-2xl",
    heroSubheadline: "mx-auto mt-3 max-w-xl text-base text-ink-muted",
    section: "mx-auto max-w-3xl",
    sectionTitle: "text-center text-2xl leading-tight lg:text-3xl",
    servicesList: "divide-y divide-border border-y border-border",
    serviceItem: "px-1 py-5",
  },
  artesanal: {
    hero: `my-4 bg-brand-primary px-5 py-8 text-brand-on-primary sm:px-8 lg:py-12 ${ASYM}`,
    heroOnBrand: true,
    heroTitle: "text-3xl leading-tight lg:text-5xl",
    heroHeadline: "mt-4 text-xl leading-snug lg:text-2xl",
    heroSubheadline: "mt-2 max-w-2xl text-base opacity-90",
    section: "",
    sectionTitle: "text-xl leading-tight lg:text-2xl",
    servicesList: "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3",
    // Tile: name, then figures, then the CTA at the bottom (flex column overrides the shared 2-column grid).
    serviceItem: `flex min-h-28 flex-col items-start justify-between gap-2 [&>[data-cta]]:order-last border-2 border-ink bg-surface px-4 py-4 ${ASYM}`,
  },
};
