import localFont from "next/font/local";
import type { Mood } from "@/lib/mood";

/**
 * The 2 self-hosted Mood families (Hito 18b, `docs/hitos/18a_fonts_selection.md`), declared ONCE here so
 * both the Dashboard shell and, since Hito 20a, the public portal (`app/(public)/[slug]/layout.tsx`) share
 * the same `next/font/local` instances instead of duplicating the files. A layout applies only the class of
 * the Mood it renders (see {@link moodFontClassName}), so a surface never pays for a family it does not use.
 *
 * `preload: false` on both: with the module imported by two layouts, `next/font` emitted a `<link
 * rel="preload">` for BOTH files on every page of either surface (measured with Playwright, Hito 20a), so a
 * Contemporáneo tenant downloaded ~134 KB of fonts it never paints. Without preload the browser fetches a
 * file only when text actually uses it, at the cost of a late swap on the first paint of that Mood.
 */
export const frauncesRoman = localFont({
  src: "./fraunces/Fraunces-Roman-Variable.woff2",
  variable: "--font-fraunces",
  weight: "100 900",
  style: "normal",
  preload: false,
});

export const spaceMonoBold = localFont({
  src: "./space-mono/SpaceMono-Bold.woff2",
  variable: "--font-space-mono-bold",
  weight: "700",
  style: "normal",
  preload: false,
});

/**
 * `className` that exposes the font variable a Mood's `[data-mood]` block in `app/globals.css` reads
 * (`--font-mood-heading`). Contemporáneo uses Geist (already global), so it adds nothing.
 *
 * @param mood the tenant's validated Mood
 * @returns the `next/font` variable class for that Mood, or `""`
 */
export function moodFontClassName(mood: Mood): string {
  switch (mood) {
    case "editorial":
      return frauncesRoman.variable;
    case "artesanal":
      return spaceMonoBold.variable;
    default:
      return "";
  }
}
