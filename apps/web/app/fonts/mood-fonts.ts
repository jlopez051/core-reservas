import { Bricolage_Grotesque, Newsreader } from "next/font/google";
import type { Mood } from "@/lib/mood";

/**
 * The 2 Mood-only families (Hito 21a, `docs/hitos/21a_rediseno_shell_propuesta.md` §3.5), declared ONCE here
 * so the Dashboard shell and the public portal (`app/(public)/[slug]/layout.tsx`) share the same `next/font`
 * instances. `next/font/google` downloads the files at build time and serves them from the app's own origin
 * (no request to Google from the visitor's browser), the same mechanism the root layout already uses.
 *
 * `preload: false` on both: with the module imported by two layouts, `next/font` would otherwise emit a
 * `<link rel="preload">` for both files on every page (measured in Hito 20a), so a Contemporáneo tenant would
 * download fonts it never paints. Without preload the browser fetches a file only when text uses it.
 * Contemporáneo needs no extra family: Instrument Sans is global (`app/layout.tsx`).
 */
export const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin", "latin-ext"],
  axes: ["opsz"],
  preload: false,
});

export const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin", "latin-ext"],
  axes: ["opsz"],
  preload: false,
});

/**
 * `className` that exposes the font variable a Mood's `[data-mood]` block in `app/globals.css` reads
 * (`--font-mood-heading` / `--font-mood-body`).
 *
 * @param mood the tenant's validated Mood
 * @returns the `next/font` variable class for that Mood, or `""` for Contemporáneo
 */
export function moodFontClassName(mood: Mood): string {
  switch (mood) {
    case "editorial":
      return newsreader.variable;
    case "artesanal":
      return bricolage.variable;
    default:
      return "";
  }
}

/** Both Mood variables, for a surface that previews every Mood at once (the Mood picker in `/settings`). */
export const allMoodFontsClassName = `${newsreader.variable} ${bricolage.variable}`;
