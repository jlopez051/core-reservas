import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/**
 * Import-boundary rule between the public portal and the private dashboard
 * (Hito 8, Fase 3 — see `apps/web/CLAUDE.md` and
 * `docs/hitos/cto-memo-hito8-fase3-frontend-location.md`, salvaguarda 3).
 *
 * Route groups alone give React-tree isolation (no shared context/session
 * between `(public)` and `(dashboard)`), but Next.js has no built-in
 * mechanism stopping a developer from importing `components/dashboard/**`
 * (or a dashboard-only helper, or a heavy dashboard-only dependency) from a
 * portal screen "because it's already built and looks close enough" — that
 * would both leak dashboard-only session helpers into an unauthenticated
 * surface and drag heavy dashboard bundles (`react-big-calendar`,
 * `@tanstack/react-table`, `react-day-picker`) into the anonymous mobile
 * client's bundle. `no-restricted-imports` turns that discipline into a
 * lint failure instead of a convention nobody remembers.
 *
 * Deliberately plain `no-restricted-imports` (not `eslint-plugin-boundaries`
 * or any other new dependency) — the existing `eslint.config.mjs` has zero
 * extra plugins beyond `eslint-config-next`, and a single directional rule
 * with a handful of `paths`/`patterns` entries doesn't need a whole
 * boundaries DSL. Reassess if the ruleset grows past this file's size.
 */
const publicPortalImportRestrictions = {
  files: ["app/(public)/**/*.{ts,tsx}", "components/public/**/*.{ts,tsx}"],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          {
            group: ["@/app/(dashboard)/*", "@/app/(dashboard)"],
            message:
              "app/(public)/** and components/public/** must never import dashboard route code — see apps/web/CLAUDE.md, Hito 8 Fase 3.",
          },
          {
            group: ["@/components/dashboard/*", "@/components/dashboard"],
            message:
              "app/(public)/** and components/public/** must never import components/dashboard/** — see apps/web/CLAUDE.md, Hito 8 Fase 3.",
          },
        ],
        paths: [
          {
            name: "@/lib/session-context",
            message:
              "The public portal never has an Operator session — lib/session-context is dashboard-only. See apps/web/CLAUDE.md, Hito 8 Fase 3.",
          },
          {
            name: "@/lib/api-server",
            importNames: ["getCurrentOperator", "getTenantBranding"],
            message:
              "getCurrentOperator/getTenantBranding are dashboard-only helpers. The public portal resolves its tenant via the public DTO instead — see apps/web/CLAUDE.md, Hito 8 Fase 3.",
          },
          {
            name: "react-big-calendar",
            message: "Dashboard-only dependency — must never reach the public portal's bundle.",
          },
          {
            name: "@tanstack/react-table",
            message: "Dashboard-only dependency — must never reach the public portal's bundle.",
          },
          {
            name: "react-day-picker",
            message: "Dashboard-only dependency — must never reach the public portal's bundle.",
          },
        ],
      },
    ],
  },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  publicPortalImportRestrictions,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
