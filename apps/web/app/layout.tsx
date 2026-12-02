import type { Metadata } from "next";
import { Geist_Mono, Instrument_Sans } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

/**
 * Only the app-wide faces live in the ROOT layout: Instrument Sans (`--font-app-sans`, the base
 * `--font-sans` of the dashboard, the public portal and `/login`) and Geist Mono (`--font-mono`). The
 * Mood-only family (Hito 21a: Newsreader for Editorial) lives in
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
  // Hito 24a: declared here (not as `app/favicon.ico`, which Next adds to EVERY page) so a business's public
  // pages can replace it with their own icon in `app/(public)/[slug]/layout.tsx`.
  icons: { icon: "/favicon.ico" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${instrumentSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
