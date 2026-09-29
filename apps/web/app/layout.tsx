import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

/**
 * Only `Geist`/`Geist Mono` live in the ROOT layout — they're the base
 * `--font-sans`/`--font-mono` used everywhere (dashboard AND the public
 * portal AND `/login`, see `globals.css`'s `body { font-family:
 * var(--font-sans) }`). The two Mood-only families added in Hito 18b
 * (Fraunces, Space Mono Bold — see `app/(dashboard)/layout.tsx`)
 * deliberately do NOT live here: `[data-mood="..."]` (and therefore
 * `--font-mood-heading`) only ever exists on the dashboard shell `<div>`,
 * never on `<html>` (`app/(dashboard)/layout.tsx`'s own comment, Hito 17a
 * — precisely so the public portal isn't themed by Mood). Declaring those
 * 2 fonts here too would still be harmless CSS-wise (the portal never
 * references `--font-fraunces`/`--font-space-mono-bold`), but
 * `next/font`'s preload/fetch is scoped to whichever layout the font
 * function is USED in (see `node_modules/next/dist/docs/.../font.md`,
 * "Preloading") — putting them in the root layout would make `/login` and
 * `/(public)/[slug]` download ~138 KB of dashboard-only fonts on every
 * load for zero visual benefit. Verified: moving them into
 * `(dashboard)/layout.tsx` measurably drops that from every route to only
 * the dashboard ones (see `docs/hitos/18b_fonts_selfhost.md`).
 */
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Core Reservas",
  description: "Dashboard de administración — Core Reservas",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
