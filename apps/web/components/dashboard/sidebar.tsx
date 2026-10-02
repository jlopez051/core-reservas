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
import { NavIcon } from "@/components/dashboard/nav-icons";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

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
  portalSlug = null,
  variant = "grouped",
}: {
  tenantName: string;
  /**
   * Hito 20a/21a. `"grouped"` (Contemporáneo): a light bar, the active item a soft fill with a brand edge.
   * `"block"` (Artesanal): the bar is a block of the Mood's dark ink (`--sidebar`, set by the Mood's tokens in
   * `app/globals.css`, no longer the tenant's colour), the active item a tab cut into the page.
   */
  variant?: "grouped" | "block";
  /** `Tenant.slug`, for the portal link in the account menu. `null` (tenant fetch failed) hides it. */
  portalSlug?: string | null;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const { items, isActive, role, pendingCount, pendingTargetId } = useDashboardNav();
  const block = variant === "block";

  return (
    <aside
      id="dashboard-sidebar"
      className={cn(
        // The collapse transition uses the Mood's base motion token: a deliberate, rare toggle, not a hover.
        "hidden h-svh shrink-0 flex-col bg-sidebar text-sidebar-foreground md:flex",
        "transition-[width] duration-[var(--motion-duration-base)] ease-[var(--motion-ease-base)] motion-reduce:transition-none",
        !block && "border-r border-sidebar-border",
        collapsed ? "w-16" : "w-60",
      )}
    >
      {/* Hito 21a: the logo moved to the Panel cover (`components/dashboard/panel-cover.tsx`); the bar keeps
          only the business name as text, so it never competes with the navigation. */}
      <div className={cn("flex h-14 items-center gap-2 px-3", collapsed && "justify-center")}>
        {!collapsed && (
          <span className="min-w-0 flex-1 truncate px-1 text-sm font-semibold" title={tenantName}>
            {tenantName}
          </span>
        )}
        <button
          type="button"
          aria-expanded={!collapsed}
          aria-controls="dashboard-sidebar"
          aria-label={collapsed ? "Expandir barra lateral" : "Colapsar barra lateral"}
          onClick={() => setCollapsed((prev) => !prev)}
          className="flex size-8 shrink-0 items-center justify-center rounded-md text-sidebar-foreground/60 outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          <ChevronIcon collapsed={collapsed} />
        </button>
      </div>

      {/* Hito 21a: groups are separated by space only (no uppercase headings), each item has an icon. */}
      <nav aria-label="Principal" className={cn("flex-1 overflow-y-auto py-2", block ? "pl-2" : "px-2")}>
        {NAV_GROUPS.map((group) => {
          const groupItems = items.filter((item) => item.group === group.id);
          if (groupItems.length === 0) return null;
          return (
            <ul key={group.id} aria-label={group.label} className="mb-4 space-y-0.5 last:mb-0">
              {groupItems.map((item) => {
                const active = isActive(item.href);
                const hasBadge = item.href === "/" && pendingTargetId !== null;
                return (
                  <li key={item.href} className="relative">
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        "relative flex items-center gap-2.5 py-2 text-sm font-medium outline-none transition-colors",
                        "duration-[var(--motion-duration-hover)] motion-reduce:transition-none",
                        "focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                        collapsed ? "justify-center px-0" : "px-2.5",
                        hasBadge && !collapsed && "pr-12",
                        block
                          ? active
                            ? "rounded-l-[var(--radius)] bg-background text-foreground"
                            : "rounded-l-[var(--radius)] text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                          : active
                            ? "rounded-md bg-sidebar-accent text-sidebar-accent-foreground before:absolute before:inset-y-2 before:-left-2 before:w-[3px] before:rounded-r-full before:bg-brand-primary"
                            : "rounded-md text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                      )}
                    >
                      <NavIcon href={item.href} className={cn("shrink-0", active ? (block ? "text-brand-primary" : "opacity-100") : "opacity-75")} />
                      {collapsed ? <span className="sr-only">{item.label}</span> : <span className="truncate">{item.label}</span>}
                    </Link>
                    {hasBadge && (
                      <SidebarPendingBadge
                        count={pendingCount}
                        oldestBookingId={pendingTargetId}
                        collapsed={collapsed}
                        className={block && active ? "text-foreground" : undefined}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          );
        })}
      </nav>

      {/* Hito 21a: one account row instead of three stacked blocks (portal link, role, logout). */}
      <div className="p-2">
        <AccountMenu role={role} portalSlug={portalSlug} collapsed={collapsed} />
      </div>
    </aside>
  );
}

/**
 * The operator's account row at the foot of the side bar (Hito 21a): role, and a menu with the portal link
 * (copyable, `PortalLink`) and "Cerrar sesión". Same content as the "Cuenta" popover of the top bar.
 */
function AccountMenu({ role, portalSlug, collapsed }: { role: OperatorRole; portalSlug: string | null; collapsed: boolean }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Cuenta: ${ROLE_LABELS[role]}`}
          className={cn(
            "flex w-full items-center gap-2.5 rounded-md p-2 text-left text-sm outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring",
            collapsed && "justify-center",
          )}
        >
          <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-sidebar-accent-foreground">
            <NavIcon href="/team" />
          </span>
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">Cuenta</span>
                <span className="block truncate text-xs opacity-70">{ROLE_LABELS[role]}</span>
              </span>
              <span aria-hidden="true" className="opacity-60">
                ⋯
              </span>
            </>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-72 space-y-3">
        {portalSlug ? <PortalLink slug={portalSlug} /> : null}
        <p className="truncate text-xs text-ink-muted">Rol: {ROLE_LABELS[role]}</p>
        <LogoutButton />
      </PopoverContent>
    </Popover>
  );
}

/**
 * Count of tenant-wide `PENDING` requests, linking to the oldest one (Hito 9 behaviour; Hito 21a look, option
 * A of `21a` §3.3): the number in tabular figures, in the bar's secondary ink, after a 6px amber dot
 * (`--status-pending`, the fixed system token). It used to be a filled 24px amber circle, the loudest thing on
 * the screen for what is only a counter. Collapsed: only the dot, over the icon.
 *
 * Target size stays 24x24 CSS px (WCAG 2.5.8 AA). Accessible name: the visible digits are `aria-hidden` and an
 * `sr-only` phrase carries the meaning, so a screen reader never announces a bare "5".
 */
export function SidebarPendingBadge({
  count,
  oldestBookingId,
  collapsed,
  className,
}: {
  count: number;
  oldestBookingId: string;
  collapsed: boolean;
  /** Text colour override, e.g. on Artesanal's active tab, which is page-coloured inside the dark bar. */
  className?: string;
}) {
  const label =
    count === 1
      ? "1 solicitud pendiente de confirmación. Ir a la más antigua."
      : `${count} solicitudes pendientes de confirmación. Ir a la más antigua.`;
  return (
    <Link
      href={`/?booking=${encodeURIComponent(oldestBookingId)}`}
      className={cn(
        "absolute flex min-h-6 min-w-6 items-center justify-center gap-1.5 rounded-md text-xs font-medium tabular-nums outline-none",
        "focus-visible:ring-2 focus-visible:ring-ring",
        collapsed ? "top-0 right-1" : "top-1/2 right-1.5 -translate-y-1/2 px-1.5 opacity-80 hover:opacity-100",
        className,
      )}
    >
      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-status-pending" />
      {!collapsed && <span aria-hidden="true">{count > 99 ? "99+" : count}</span>}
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
