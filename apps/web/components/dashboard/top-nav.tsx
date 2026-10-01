"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { LogoutButton } from "@/components/dashboard/logout-button";
import { PortalLink } from "@/components/dashboard/portal-link";
import { ROLE_LABELS, SidebarPendingBadge, useDashboardNav } from "@/components/dashboard/sidebar";

/**
 * Editorial's navigation (Hito 20a, `docs/hitos/20a_moods_composicion_propuesta.md`): no side bar. The
 * tenant's name is the masthead, the sections are a row of text links under it (scrolls sideways on a
 * phone instead of wrapping), and the account things (portal link, role, logout) live in one "Cuenta"
 * popover so the page keeps a single reading column. Below 768px every Mood uses it (the side bar is hidden
 * there). Same items, role filter, active rule and pending
 * badge as the side bar (`useDashboardNav`).
 */
export function DashboardTopNav({ tenantName, portalSlug }: { tenantName: string; portalSlug: string | null }) {
  const { items, isActive, role, pendingCount, pendingTargetId } = useDashboardNav();

  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex w-full max-w-[1120px] items-end justify-between gap-4 px-4 pt-5 sm:px-8">
        <p className="mood-heading min-w-0 truncate text-[28px] leading-tight text-ink" title={tenantName}>
          {tenantName}
        </p>
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="mb-1 shrink-0 rounded-md px-2 py-1.5 text-sm font-medium text-ink-muted outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Cuenta
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 space-y-3">
            {portalSlug ? <PortalLink slug={portalSlug} /> : null}
            <p className="truncate text-xs text-ink-muted">Rol: {ROLE_LABELS[role]}</p>
            <LogoutButton />
          </PopoverContent>
        </Popover>
      </div>
      <nav aria-label="Principal" className="mx-auto w-full max-w-[1120px] px-4 sm:px-8">
        <ul className="-mx-1 flex gap-x-5 overflow-x-auto px-1 pt-2">
          {items.map((item) => {
            const active = isActive(item.href);
            return (
              <li key={item.href} className="relative shrink-0">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center border-b-2 text-[15px] outline-none transition-colors",
                    "duration-[var(--motion-duration-hover)] motion-reduce:transition-none",
                    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                    active ? "border-brand-primary font-semibold text-ink" : "border-transparent text-ink-muted hover:text-ink",
                    item.href === "/" && pendingTargetId !== null && "pr-10",
                  )}
                >
                  {item.label}
                </Link>
                {item.href === "/" && pendingTargetId !== null ? (
                  <SidebarPendingBadge count={pendingCount} oldestBookingId={pendingTargetId} collapsed={false} />
                ) : null}
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
