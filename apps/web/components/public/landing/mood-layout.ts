import type { LandingDesign } from "@core-reservas/types";
import type { Mood } from "@/lib/mood";

/**
 * Per-Mood COMPOSITION of the landing (Hito 20d, redesigned in Hito 21d,
 * `docs/hitos/21d_landing_rediseno.md`): not only tokens, but which hero, which services layout and which
 * testimonials layout each Mood uses, plus the class strings of every repeated surface. Same three directions
 * as the rest of the portal: Contemporáneo precise (split hero, services as a table), Editorial a magazine
 * (centred masthead, full-bleed cover, services as a two-column menu, a pull quote).
 *
 * Typed `Record<Mood, ...>` so a new Mood without a landing layout does not compile. Class strings are
 * complete literals (Tailwind only generates what it reads verbatim). Colours come only from the portal and
 * Mood tokens; shapes from `--radius`/`--radius-corner-accent`.
 */
export interface LandingMoodLayout {
  /** Hito 24b: `cover` (photo full-bleed, text over it) and `collage` (text beside three photos) join the
   * Moods' own two; a business may pick any of them (`resolveLandingLayout`). */
  hero: "split" | "masthead" | "cover" | "collage";
  /** Hito 24b: alignment of headings and short blocks, the Mood's own (independent of the hero chosen). */
  align: "start" | "center";
  services: "table" | "menu" | "cards";
  /** Hito 24b: team as portrait cards (each Mood's own grid) or as a compact row of names. */
  teamStyle: "portraits" | "row";
  testimonials: "cards" | "pull";
  /** Vertical rhythm of every middle section. */
  section: string;
  /** Extra width constraint inside the page container (Editorial reads narrower). */
  inner: string;
  /** Section heading row (title + optional note). */
  sectionHead: string;
  sectionTitle: string;
  /** The hours/address/phone strip under the hero. */
  facts: string;
  factItem: string;
  /** Rounded corner of photos (about, gallery). */
  imageRadius: string;
  about: string;
  aboutImage: string;
  aboutText: string;
  highlights: string;
  highlightItem: string;
  highlightTitle: string;
  team: string;
  teamItem: string;
  teamPhoto: string;
  teamName: string;
  faqItem: string;
  /** Closing "book now" block. */
  final: string;
  finalTitle: string;
  /** Classes added to the closing block's button (inverted where the block is dark). */
  finalButton: string;
  nav: string;
  navName: string;
}

export const LANDING_MOOD_LAYOUTS: Record<Mood, LandingMoodLayout> = {
  contemporaneo: {
    hero: "split",
    align: "start",
    services: "table",
    teamStyle: "portraits",
    testimonials: "cards",
    section: "py-12 lg:py-16",
    inner: "",
    sectionHead: "mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-2",
    sectionTitle: "text-3xl leading-tight lg:text-4xl",
    facts: "grid divide-y divide-border rounded-[var(--radius)] border border-border bg-card sm:auto-cols-fr sm:grid-flow-col sm:divide-x sm:divide-y-0",
    factItem: "px-5 py-4",
    imageRadius: "rounded-[calc(var(--radius)*1.4)]",
    about: "grid items-center gap-8 md:grid-cols-2 md:gap-14",
    aboutImage: "aspect-[4/3]",
    aboutText: "text-lg leading-relaxed",
    highlights: "grid gap-6 border-t border-border pt-6 sm:grid-cols-2 lg:auto-cols-fr lg:grid-flow-col",
    highlightItem: "",
    highlightTitle: "text-base font-semibold text-ink",
    team: "grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4",
    teamItem: "",
    teamPhoto: "aspect-[4/5] w-full rounded-[calc(var(--radius)*1.2)]",
    teamName: "mt-3 text-base font-semibold text-ink",
    faqItem: "border-b border-border py-4",
    final:
      "flex flex-col items-start gap-6 rounded-[calc(var(--radius)*1.6)] bg-ink p-8 text-surface sm:flex-row sm:items-center sm:justify-between lg:p-12",
    finalTitle: "text-3xl leading-tight text-surface lg:text-4xl",
    finalButton: "bg-surface text-ink hover:bg-surface/90",
    nav: "border-b border-border bg-surface/90 backdrop-blur",
    navName: "text-base font-bold text-ink",
  },
  editorial: {
    hero: "masthead",
    align: "center",
    services: "menu",
    teamStyle: "portraits",
    testimonials: "pull",
    section: "py-14 lg:py-24",
    inner: "mx-auto max-w-4xl",
    sectionHead: "mb-10 text-center lg:mb-14",
    sectionTitle: "text-4xl leading-tight lg:text-5xl",
    facts: "grid divide-y divide-border border-b border-border text-center sm:auto-cols-fr sm:grid-flow-col sm:divide-x sm:divide-y-0",
    factItem: "px-5 py-5",
    imageRadius: "rounded-[var(--radius)]",
    about: "grid items-start gap-10 md:grid-cols-[5fr_6fr] md:gap-16",
    aboutImage: "aspect-[3/4]",
    aboutText: "mood-heading text-xl leading-relaxed lg:text-2xl",
    highlights: "grid gap-8 text-center sm:grid-cols-2 lg:auto-cols-fr lg:grid-flow-col",
    highlightItem: "",
    highlightTitle: "mood-heading text-2xl text-ink",
    team: "grid grid-cols-2 gap-8 text-center sm:grid-cols-3",
    teamItem: "flex flex-col items-center",
    teamPhoto: "aspect-square w-32 rounded-full sm:w-40",
    teamName: "mood-heading mt-4 text-2xl text-ink",
    faqItem: "border-b border-border py-5",
    final: "flex flex-col items-center gap-6 border-t border-border pt-16 text-center lg:pt-24",
    finalTitle: "text-5xl leading-tight text-ink lg:text-6xl",
    finalButton: "",
    nav: "border-b border-border bg-surface/95 backdrop-blur",
    navName: "mood-heading text-xl text-ink",
  },
};

/** Width of the landing (wider than the funnel's `PAGE_CONTAINER`: the landing is a page, not a form). */
export const LANDING_CONTAINER = "mx-auto w-full max-w-[1120px] px-4 sm:px-6";

/**
 * The Mood's composition with the business's own design choices on top (Hito 24b). Each `"mood"` keeps what
 * the Mood does; colours, spacing and type scale always stay the Mood's, so every combination is one we test.
 */
export function resolveLandingLayout(mood: Mood, design: Pick<LandingDesign, "hero" | "servicesLayout" | "teamLayout">): LandingMoodLayout {
  const base = LANDING_MOOD_LAYOUTS[mood];
  return {
    ...base,
    hero: design.hero === "mood" ? base.hero : design.hero,
    services: design.servicesLayout === "mood" ? base.services : design.servicesLayout,
    teamStyle: design.teamLayout === "mood" ? base.teamStyle : design.teamLayout,
  };
}

