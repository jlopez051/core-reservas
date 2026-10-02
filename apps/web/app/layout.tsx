import type { Metadata } from "next";
import { Geist_Mono, Instrument_Sans } from "next/font/google";
import "./globals.css";

/**
 * Only the app-wide faces live in the ROOT layout: Instrument Sans (`--font-app-sans`, the base
 * `--font-sans` of the dashboard, the public portal and `/login`) and Geist Mono (`--font-mono`). The two
 * Mood-only families (Hito 21a: Newsreader for Editorial, Bricolage Grotesque for Artesanal) live in
 * `app/fonts/mood-fonts.ts` and are applied only by the layout that renders that Mood, with
 * `preload: false`, so a page never downloads a family it does not paint.
 */
/** Hito 21a: the app's base face (Contemporáneo, Editorial's body, `/login`), replacing Geist Sans. */
const instrumentSans = Instrument_Sans({
  variable: "--font-app-sans",
  subsets: ["latin", "latin-ext"],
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
      className={`${instrumentSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
