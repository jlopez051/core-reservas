import type { ReactNode } from "react";

/**
 * 16px stroke icons of the dashboard navigation (Hito 21a, `docs/hitos/21a_rediseno_shell_propuesta.md`
 * §3.2), replacing the `•` bullet before every item. Hand-written SVG on purpose: the project has no icon
 * dependency (adding one is a `package.json` change, root `CLAUDE.md` §4.2) and eight glyphs do not justify
 * one. `currentColor` only, so every Mood and the active state colour them through the text colour.
 */
const PATHS: Record<string, ReactNode> = {
  "/": (
    <>
      <rect x="3" y="4.5" width="18" height="16" rx="2" />
      <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
    </>
  ),
  "/clients": (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.7 3 2.5 3.5 5.2" />
    </>
  ),
  "/resources": <path d="M4 7l8-4 8 4-8 4-8-4zM4 12l8 4 8-4M4 17l8 4 8-4" />,
  "/services": (
    <>
      <path d="M3 12V4h8l10 10-8 8L3 12z" />
      <circle cx="7.5" cy="8" r="1.3" />
    </>
  ),
  "/products": (
    <>
      <path d="M5 8h14l-1.2 12.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8L5 8z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </>
  ),
  "/finanzas": <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  "/team": (
    <>
      <circle cx="12" cy="7" r="3.5" />
      <path d="M5 21c.6-4 3.4-6.5 7-6.5s6.4 2.5 7 6.5" />
    </>
  ),
  "/settings/landing": (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z" />
    </>
  ),
  "/settings": (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v3M12 18.5v3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M2.5 12h3M18.5 12h3M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1" />
    </>
  ),
};

/** Icon of a nav item by its `href`; nothing for an unknown one (a new item without an icon still renders). */
export function NavIcon({ href, className }: { href: string; className?: string }) {
  const paths = PATHS[href];
  if (!paths) return null;
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {paths}
    </svg>
  );
}
