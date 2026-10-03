import type { CSSProperties } from "react";
import { Archivo, Bricolage_Grotesque, Cormorant, DM_Sans, DM_Serif_Display, Work_Sans, Young_Serif } from "next/font/google";
import type { LandingFontPair } from "@core-reservas/types";

/**
 * Hito 24b — the curated font pairs a business can pick for its public pages, independent of its Mood.
 * Same mechanism as `mood-fonts.ts`: `next/font/google` downloads the files at build time and serves them
 * from our own origin, and `preload: false` so a page only fetches the faces its text actually uses (a
 * visitor of a "clásica" site never downloads the "sólida" files).
 *
 * Each pair overrides the variables the Mood blocks of `app/globals.css` set (`--font-mood-heading`,
 * `--font-mood-body` and the heading weight/tracking/stretch), as an inline style on the same root, so every
 * `.mood-heading`/`.mood-figure` and the body text follow it without touching a component.
 */
const cormorant = Cormorant({ variable: "--font-pair-cormorant", subsets: ["latin", "latin-ext"], preload: false });
const youngSerif = Young_Serif({ variable: "--font-pair-young-serif", subsets: ["latin", "latin-ext"], weight: "400", preload: false });
const workSans = Work_Sans({ variable: "--font-pair-work-sans", subsets: ["latin", "latin-ext"], preload: false });
const bricolage = Bricolage_Grotesque({ variable: "--font-pair-bricolage", subsets: ["latin", "latin-ext"], axes: ["opsz"], preload: false });
const archivo = Archivo({ variable: "--font-pair-archivo", subsets: ["latin", "latin-ext"], axes: ["wdth"], preload: false });
const dmSerif = DM_Serif_Display({ variable: "--font-pair-dm-serif", subsets: ["latin", "latin-ext"], weight: "400", preload: false });
const dmSans = DM_Sans({ variable: "--font-pair-dm-sans", subsets: ["latin", "latin-ext"], preload: false });

type FontVars = CSSProperties & Record<`--${string}`, string>;

interface PairDefinition {
  className: string;
  style: FontVars;
}

const APP_SANS = "var(--font-app-sans)";

const PAIRS: Record<Exclude<LandingFontPair, "mood">, PairDefinition> = {
  // High-contrast Garamond titles over a quiet sans: calm, precise.
  clasica: {
    className: cormorant.variable,
    style: {
      "--font-mood-heading": "var(--font-pair-cormorant)",
      "--font-mood-body": APP_SANS,
      "--font-mood-heading-weight": "600",
      "--font-mood-heading-tracking": "0em",
      "--font-mood-heading-stretch": "normal",
    },
  },
  // Rounded, sturdy serif titles with a friendly grotesque body: warm, hand-made.
  calida: {
    className: `${youngSerif.variable} ${workSans.variable}`,
    style: {
      "--font-mood-heading": "var(--font-pair-young-serif)",
      "--font-mood-body": "var(--font-pair-work-sans)",
      "--font-mood-heading-weight": "400",
      "--font-mood-heading-tracking": "-0.01em",
      "--font-mood-heading-stretch": "normal",
    },
  },
  // Tight, characterful grotesque titles: energetic, current.
  moderna: {
    className: bricolage.variable,
    style: {
      "--font-mood-heading": "var(--font-pair-bricolage)",
      "--font-mood-body": APP_SANS,
      "--font-mood-heading-weight": "700",
      "--font-mood-heading-tracking": "-0.03em",
      "--font-mood-heading-stretch": "normal",
    },
  },
  // Wide, heavy titles and the same family at normal width for the text: robust, workshop-like.
  solida: {
    className: archivo.variable,
    style: {
      "--font-mood-heading": "var(--font-pair-archivo)",
      "--font-mood-body": "var(--font-pair-archivo)",
      "--font-mood-heading-weight": "800",
      "--font-mood-heading-tracking": "-0.01em",
      "--font-mood-heading-stretch": "125%",
    },
  },
  // Display serif titles with a geometric body: classic signage, strong contrast.
  contraste: {
    className: `${dmSerif.variable} ${dmSans.variable}`,
    style: {
      "--font-mood-heading": "var(--font-pair-dm-serif)",
      "--font-mood-body": "var(--font-pair-dm-sans)",
      "--font-mood-heading-weight": "400",
      "--font-mood-heading-tracking": "-0.01em",
      "--font-mood-heading-stretch": "normal",
    },
  },
};

/**
 * Class (font variables) and inline style (Mood font overrides) of a pair, for the public root and the
 * editor preview. `"mood"` returns nothing: the Mood's own fonts apply.
 */
export function fontPairRoot(pair: LandingFontPair): { className: string; style: FontVars } {
  return pair === "mood" ? { className: "", style: {} } : PAIRS[pair];
}

/** Every pair's font variables, for the editor, which shows each pair's sample in its own face. */
export const allPairFontsClassName = Object.values(PAIRS)
  .map((pair) => pair.className)
  .join(" ");

/** How a pair's titles look (family, weight, width, tracking), for the editor's samples. */
export function fontPairSampleStyle(pair: LandingFontPair): CSSProperties {
  const vars = pair === "mood" ? null : PAIRS[pair].style;
  return {
    fontFamily: vars ? String(vars["--font-mood-heading"]) : "var(--font-mood-heading)",
    fontWeight: vars ? String(vars["--font-mood-heading-weight"]) : "var(--font-mood-heading-weight)",
    fontStretch: vars ? String(vars["--font-mood-heading-stretch"]) : "normal",
    letterSpacing: vars ? String(vars["--font-mood-heading-tracking"]) : "var(--font-mood-heading-tracking)",
  };
}
