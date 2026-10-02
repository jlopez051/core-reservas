"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { OperatorRole } from "@core-reservas/types";
import { cn } from "@/lib/utils";
import { useSession } from "@/lib/session-context";
import { useCan } from "@/hooks/use-can";
import { usePendingBookings } from "@/lib/pending-bookings-context";
import { LogoutButton } from "@/components/dashboard/logout-button";
import { PortalLink } from "@/components/dashboard/portal-link";

/**
 * Dashboard shell nav items. `Resources`/`Services` were added in Hito 7
 * Tanda 1 (Fase 1/2) — visible to BOTH `OperatorRole`s: `TENANT_STAFF` can
 * read both listings, only the mutation controls INSIDE each screen are
 * role-gated (see `hooks/use-can.ts` / `components/auth/role-gate.tsx`),
 * so the nav item itself is never hidden per-role. `Clientes` was added in
 * Hito 7 Tanda 2 (Fase 3) — same "visible to both roles" rule: `/clients`
 * has no role-gated controls at all (`/api/users` gives `TENANT_ADMIN` and
 * `TENANT_STAFF` identical permission, see `app/(dashboard)/clients/page.tsx`'s
 * doc comment), so there is nothing to hide either way.
 *
 * `Equipo` was added in Hito 7 Tanda 3 (Fase 5) and is DIFFERENT from the
 * three items above: verified directly against
 * `apps/api/src/routes/operator.routes.ts` (and re-confirmed by forced
 * `curl`, see `docs/hitos/07c_business_ui_tanda3.md`) that ALL 4 verbs of
 * `/api/operators` — including the two `GET`s, not just the mutations —
 * require `authorize('TENANT_ADMIN')` ONLY. `TENANT_STAFF` gets `403` even
 * on `GET /api/operators`, so unlike `Resources`/`Services` there is no
 * read-only view to offer a `TENANT_STAFF` — the item itself is hidden via
 * `adminOnly: true` below, rather than showing a nav link to a page that
 * would always fail to load for that role. `app/(dashboard)/team/page.tsx`
 * independently double-checks the role before fetching (defense in depth
 * for anyone who navigates to `/team` directly by URL), consistent with
 * this hook returning purely a UX decision, never the real enforcement.
 *
 * `Ajustes` was added in Hito 7 Tanda 3 (Fase 6 frontend) and is back to
 * the `Resources`/`Services`/`Clientes` shape, NOT the `Equipo` one:
 * verified against `apps/api/src/routes/tenant.routes.ts` — `GET
 * /api/tenants/:id` only requires `authenticate` (ANY role), while only
 * `PATCH /api/tenants/:id/branding` requires `authorize('TENANT_ADMIN')`.
 * So `TENANT_STAFF` CAN read `/settings` (a real, honest read-only view of
 * the tenant's branding) — only the "Guardar" control is disabled, inside
 * `app/(dashboard)/settings/page.tsx`, not the nav item.
 *
 * Hito 9, Fase B (`docs/hitos/09a_blueprint_design.md` section 4): the
 * `Dashboard` item carries an ACTIONABLE badge with the tenant-wide count of
 * `PENDING` requests (never day-scoped, unlike the `/` KPI card). The badge
 * is its own `<Link>` (a link nested inside the item's link would be invalid
 * HTML) to `/?booking=<id of the OLDEST pending request>` — oldest by
 * `createdAt`, i.e. the customer who has waited longest for an answer — so
 * the page lands on that day and highlights that card. `count === 0` renders
 * NOTHING (no "0", no empty circle: "cero UI muerta", `08d` section 7.1).
 * Data comes from `lib/pending-bookings-context.tsx`, the same source the
 * Agenda/Calendario actions update optimistically.
 */
/**
 * `Finanzas` (Hito 17a): added here because this Mood/Bento task restyles
 * the sidebar anyway and the founder's task brief for this hito explicitly
 * assigns this ONE link to Developers — the `/finanzas` ROUTE itself is
 * built in parallel by another agent (`hito17-finanzas-panel`) and is NOT
 * touched by this file/task (`app/(dashboard)/finanzas/**` is off-limits
 * here, per the coordination rules for this hito). `adminOnly: false`
 * mirrors `Resources`/`Services`/`Clientes` — no route-level permission
 * check exists yet to gate it differently (same "visible to both roles,
 * gate inside the screen if needed" default every non-`Equipo` item uses).
 */
/** Hito 20a: section of the nav, by the job the operator is doing (labels sin firma de Marketing). */
type NavGroup = "dia" | "catalogo" | "negocio";

export const NAV_GROUPS: readonly { id: NavGroup; label: string }[] = [
  { id: "dia", label: "Día a día" },
  { id: "catalogo", label: "Catálogo" },
  { id: "negocio", label: "Negocio" },
];

const NAV_ITEMS = [
  { href: "/", label: "Panel", adminOnly: false, group: "dia" },
  { href: "/clients", label: "Clientes", adminOnly: false, group: "dia" },
  { href: "/resources", label: "Recursos", adminOnly: false, group: "catalogo" },
  { href: "/services", label: "Servicios", adminOnly: false, group: "catalogo" },
  { href: "/finanzas", label: "Finanzas", adminOnly: false, group: "negocio" },
  { href: "/team", label: "Equipo", adminOnly: true, group: "negocio" },
  // Hito 20d: landing editor. Admin-only like `/team`: its API is `TENANT_ADMIN` only.
  { href: "/settings/landing", label: "Página web", adminOnly: true, group: "negocio" },
  { href: "/settings", label: "Ajustes", adminOnly: false, group: "negocio" },
] as const satisfies readonly { href: string; label: string; adminOnly: boolean; group: NavGroup }[];

export type DashboardNavItem = (typeof NAV_ITEMS)[number];

/** Active nav item = the LONGEST `href` that prefixes the path, so `/settings/landing` does not also light up `/settings`. */
function getActiveHref(pathname: string): string | null {
  if (pathname === "/") return "/";
  const matches = NAV_ITEMS.filter((item) => item.href !== "/" && (pathname === item.href || pathname.startsWith(`${item.href}/`)));
  return matches.reduce<string | null>((best, item) => (best === null || item.href.length > best.length ? item.href : best), null);
}

// Marketing sign-off, unchanged (Hito 13, `docs/hitos/13b_copy_signoff.md`):
// clear, agnostic labels already used consistently in `/team` — was flagged
// "sin firma de Marketing" in `docs/hitos/12c_m3_emails_operator.md`.
export const ROLE_LABELS: Record<OperatorRole, string> = {
  TENANT_ADMIN: "Administrador",
  TENANT_STAFF: "Personal",
};

/**
 * Everything any Mood's navigation needs (Hito 20a: the side bar and Editorial's top bar share it, so the
 * role filter, the active-item rule and the pending badge can never drift between them).
 */
export function useDashboardNav() {
  const { role } = useSession();
  const pathname = usePathname();
  const isAdmin = useCan("TENANT_ADMIN");
  const { count: pendingCount, oldest: oldestPending } = usePendingBookings();
  const items = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  // Hito 20d: longest matching `href` wins, so `/settings/landing` does not also light up `/settings`.
  const activeHref = getActiveHref(pathname);
  const isActive = (href: string) => href === activeHref;
  return {
    items,
    isActive,
    role,
    pendingCount,
    /** Id of the oldest `PENDING` request, `null` when the badge must not render. */
    pendingTargetId: pendingCount > 0 && oldestPending !== null ? oldestPending.id : null,
  };
}

/**
 * Structural dashboard shell — collapsible, dense, keyboard-accessible.
 *
 * Accessibility:
 * - The toggle button has an explicit `aria-expanded`/`aria-controls`
 *   pair and an accessible name that changes with state (not just an
 *   icon).
 * - Every interactive element keeps a visible `focus-visible` ring
 *   (`focus-visible:ring-2 focus-visible:ring-ring`) — never
 *   `outline-none` without a replacement, so keyboard users always see
 *   where focus is.
 * - The nav landmark uses `<nav aria-label="Principal">` and the active
 *   item is marked `aria-current="page"`.
 */
export function DashboardSidebar({
  tenantName,
  logoUrl,
  portalSlug = null,
  variant = "grouped",
}: {
  tenantName: string;
  /**
   * Hito 20a. `"grouped"` (Contemporáneo): neutral bar, items under "Día a día / Catálogo / Negocio".
   * `"block"` (Artesanal): the whole bar is a solid block of the tenant's colour (`--brand-on-primary`
   * text, contrast guaranteed by `getAccessibleBrandColors`), the active item a tab cut into the page.
   */
  variant?: "grouped" | "block";
  /** `Tenant.slug`, to show the public portal link (`PortalLink`) at the bottom of the
   * expanded sidebar (Hito 12, M3 / B5). `null` (tenant fetch failed) hides it. */
  portalSlug?: string | null;
  /** `TenantBrandingInfo["logoUrl"]` (`lib/api-server.ts`) resolved
   * server-side by `app/(dashboard)/layout.tsx`. `null`/empty falls back to
   * the plain-text `tenantName` already rendered here — no regression for
   * tenants that never configured a logo. Native `<img>` on purpose (not
   * `next/image`): the URL is arbitrary per-tenant, external, operator-set
   * data (see `/settings`), so allow-listing it would mean touching
   * `next.config.ts#images.remotePatterns`, out of scope for this fix. */
  logoUrl?: string | null;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const { items, isActive, role, pendingCount, pendingTargetId } = useDashboardNav();
  const block = variant === "block";

  return (
    <aside
      id="dashboard-sidebar"
      className={cn(
        // Hito 17a: the collapse transition now uses the Mood's base motion
        // token instead of a hardcoded `duration-150` — `width` is a
        // layout-affecting property (per `16c` §3.2's rule against animating
        // it for FREQUENT interactions like hover), but collapse/expand is a
        // deliberate, rare, user-initiated toggle, not a repeated hover — the
        // same distinction `16c` draws for Bento "grow" interactions.
        "hidden h-svh shrink-0 flex-col md:flex transition-[width] duration-[var(--motion-duration-base)] ease-[var(--motion-ease-base)] motion-reduce:transition-none",
        block
          ? "bg-brand-primary text-brand-on-primary"
          : "border-r border-sidebar-border bg-sidebar text-sidebar-foreground",
        collapsed ? "w-16" : "w-64",
      )}
    >
      <div className={cn("flex h-14 items-center justify-between gap-2 px-3", !block && "border-b border-sidebar-border")}>
        {!collapsed &&
          (logoUrl ? (
            // Founder's second polish round (post-Tanda-3 closeout,
            // `hito7-tanda3-polish-round2`): the bare `<img>` from the
            // previous round rendered small and broke visually against
            // logo assets with a transparent/dark background. This fixed,
            // white, padded container gives every tenant logo a consistent,
            // legible frame regardless of the source image's own background
            // or aspect ratio. `dark:bg-white` is defensive — the app has no
            // theme toggle today, but this keeps the container correct the
            // moment one ships. Text fallback below (no `logoUrl`) is
            // untouched, deliberately outside this container.
            <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-white p-1 dark:bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary per-tenant external URL, see prop doc comment above */}
              <img src={logoUrl} alt={tenantName} className="h-full w-full object-contain" />
            </div>
          ) : (
            <span className="truncate text-sm font-semibold tabular-nums" title={tenantName}>
              {tenantName}
            </span>
          ))}
        <button
          type="button"
          aria-expanded={!collapsed}
          aria-controls="dashboard-sidebar"
          aria-label={collapsed ? "Expandir barra lateral" : "Colapsar barra lateral"}
          onClick={() => setCollapsed((prev) => !prev)}
          className={cn(
            "ml-auto flex size-8 shrink-0 items-center justify-center rounded-md outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
            block
              ? "hover:bg-[color-mix(in_oklab,currentColor_15%,transparent)]"
              : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
          )}
        >
          <ChevronIcon collapsed={collapsed} />
        </button>
      </div>

      <nav aria-label="Principal" className={cn("flex-1 overflow-y-auto py-3", block ? "pl-2" : "px-2")}>
        {NAV_GROUPS.map((group) => {
          const groupItems = items.filter((item) => item.group === group.id);
          if (groupItems.length === 0) return null;
          return (
            <div key={group.id} className="mb-3 last:mb-0">
              {/* Collapsed: the heading would be a clipped word; a thin rule keeps the grouping visible. */}
              {collapsed ? (
                <div aria-hidden="true" className="mx-2 mb-2 border-t border-current opacity-20" />
              ) : (
                <p className={cn("mb-1 px-2.5 text-[11px] font-semibold tracking-wide uppercase", block ? "opacity-80" : "text-ink-muted")}>
                  {group.label}
                </p>
              )}
              <ul className="space-y-0.5">
                {groupItems.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <li key={item.href} className="relative">
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex items-center gap-2 px-2.5 py-2 text-sm font-medium outline-none transition-colors",
                          "duration-[var(--motion-duration-hover)] motion-reduce:transition-none",
                          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                          block
                            ? active
                              ? "rounded-l-[var(--radius)] bg-muted text-ink"
                              : "rounded-l-[var(--radius)] hover:bg-[color-mix(in_oklab,currentColor_15%,transparent)]"
                            : active
                              ? "rounded-md bg-sidebar-accent text-sidebar-accent-foreground"
                              : "rounded-md text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                          collapsed && "justify-center",
                        )}
                      >
                        <span aria-hidden="true">•</span>
                        {!collapsed && <span>{item.label}</span>}
                      </Link>
                      {item.href === "/" && pendingTargetId !== null && (
                        <SidebarPendingBadge count={pendingCount} oldestBookingId={pendingTargetId} collapsed={collapsed} />
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className={cn("p-2", block ? "m-2 rounded-[var(--radius)] bg-surface text-ink" : "border-t border-sidebar-border")}>
        {!collapsed && portalSlug && <PortalLink slug={portalSlug} />}
        {/* Role label in the owner's language (Hito 12, M3; same labels as `/team`) — sin firma de Marketing. */}
        {!collapsed && <p className="mb-2 truncate px-1 text-xs text-ink-muted">Rol: {ROLE_LABELS[role]}</p>}
        <LogoutButton />
      </div>
    </aside>
  );
}

/**
 * Amber (`--status-pending`, the fixed system token — no new color) count of
 * pending requests, linking to the oldest one. Expanded: vertically centred
 * at the item's right edge. Collapsed (labels hidden): a small overlay on the
 * item's top-right corner, so the urgency signal never depends on the
 * sidebar being expanded (`09a` section 4).
 *
 * Size: `min-h-6 min-w-6` (24px) rather than the blueprint's 20px minimum —
 * WCAG 2.5.8 (AA) sets 24x24 CSS px as the minimum pointer target for a link.
 * Accessible name: the visible digits are `aria-hidden` and an `sr-only`
 * phrase gives the whole meaning ("5 solicitudes pendientes de
 * confirmación"), so a screen reader never announces a bare "5".
 */
export function SidebarPendingBadge({
  count,
  oldestBookingId,
  collapsed,
}: {
  count: number;
  oldestBookingId: string;
  collapsed: boolean;
}) {
  const label =
    count === 1
      ? "1 solicitud pendiente de confirmación. Ir a la más antigua."
      : `${count} solicitudes pendientes de confirmación. Ir a la más antigua.`;
  return (
    <Link
      href={`/?booking=${encodeURIComponent(oldestBookingId)}`}
      className={cn(
        "absolute flex min-h-6 min-w-6 items-center justify-center rounded-full bg-status-pending px-1.5 text-xs font-semibold tabular-nums text-status-pending-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        collapsed ? "-top-0.5 -right-0.5" : "top-1/2 right-2 -translate-y-1/2",
      )}
    >
      <span aria-hidden="true">{count > 99 ? "99+" : count}</span>
      <span className="sr-only">{label}</span>
    </Link>
  );
}

function ChevronIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      aria-hidden="true"
      className={cn("transition-transform duration-150", collapsed && "rotate-180")}
    >
      <path
        d="M10 3L5 8l5 5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
