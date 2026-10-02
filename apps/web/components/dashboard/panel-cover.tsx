"use client";

import { useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useDashboardMood } from "@/lib/dashboard-mood-context";
import { usePendingBookings } from "@/lib/pending-bookings-context";
import { useTenantSchedule } from "@/lib/tenant-schedule-context";
import { isValidTimeZone } from "@/lib/zoned-time";
import { currentHour, greeting, initials } from "@/lib/panel-cover";

/**
 * The cover of the Panel, the first screen after login (Hito 21a, `docs/hitos/21a_rediseno_shell_propuesta.md`
 * §3.1). It is where the tenant's logo lives now that the side bar shows only navigation: a greeting by time
 * of day as the page title, the business name and today's date, the logo in a small white tile, the link to the public page and, when
 * requests are waiting, a shortcut to the oldest one.
 *
 * Background: `Tenant.coverImageUrl` under a dark veil for legibility; with no cover (or one that fails to
 * load) the Mood's generated `.mood-pattern` (`app/globals.css`) in the brand colour. Native `<img>` because
 * the URL is arbitrary per-tenant https data (same reason as the portal, see `portal-cover-panel.tsx`).
 */
export function PanelCover() {
  const { tenantName, logoUrl, coverImageUrl, portalSlug } = useDashboardMood();
  const { count: pendingCount, oldest } = usePendingBookings();
  const schedule = useTenantSchedule();
  const [coverFailed, setCoverFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const hasPhoto = Boolean(coverImageUrl) && !coverFailed;
  const timeZone = schedule?.timezone && isValidTimeZone(schedule.timezone) ? schedule.timezone : undefined;

  return (
    <section
      aria-labelledby="panel-cover-title"
      className={cn(
        "relative isolate flex min-h-[132px] flex-wrap items-end justify-between gap-4 overflow-hidden rounded-[var(--radius)] p-4 sm:min-h-[168px] sm:p-5",
        hasPhoto ? "text-white" : "border border-border text-ink",
      )}
    >
      {hasPhoto ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary per-tenant external URL, see doc comment */}
          <img
            src={coverImageUrl as string}
            alt=""
            onError={() => setCoverFailed(true)}
            className="absolute inset-0 -z-10 size-full object-cover"
          />
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-black/60 via-black/25 to-black/5" />
        </>
      ) : (
        <div aria-hidden="true" className="mood-pattern absolute inset-0 -z-10 [mask-image:linear-gradient(100deg,transparent_25%,#000_75%)]" />
      )}

      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[calc(var(--radius)*0.9)] bg-white p-1 shadow-sm sm:size-12">
          {logoUrl && !logoFailed ? (
            // eslint-disable-next-line @next/next/no-img-element -- arbitrary per-tenant external URL, see doc comment
            <img src={logoUrl} alt="" onError={() => setLogoFailed(true)} className="size-full object-contain" />
          ) : (
            <span aria-hidden="true" className="text-sm font-bold tracking-tight text-brand-primary">
              {initials(tenantName)}
            </span>
          )}
        </span>
        <div className="min-w-0">
          <p
            className={cn("truncate text-xs font-medium sm:text-sm", hasPhoto ? "text-white/85" : "text-ink-muted")}
            suppressHydrationWarning
          >
            {tenantName} · {formatToday(timeZone)}
          </p>
          {/* The name is already in the side bar or the top bar: the title greets instead of repeating it. */}
          <h1 id="panel-cover-title" className="mood-heading truncate text-xl leading-tight sm:text-2xl" suppressHydrationWarning>
            {greeting(currentHour(timeZone))}
          </h1>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {portalSlug ? (
          <a
            href={`/${encodeURIComponent(portalSlug)}`}
            target="_blank"
            rel="noreferrer"
            className={cn(coverActionClass, hasPhoto ? "border-white/40 bg-white/15 text-white hover:bg-white/25" : "border-border bg-card text-ink hover:bg-muted")}
          >
            Ver tu página
            <span aria-hidden="true">↗</span>
            <span className="sr-only">(se abre en una pestaña nueva)</span>
          </a>
        ) : null}
        {pendingCount > 0 && oldest !== null ? (
          <Link
            href={`/?booking=${encodeURIComponent(oldest.id)}`}
            className={cn(coverActionClass, "border-status-pending bg-card text-ink hover:bg-muted")}
          >
            <span aria-hidden="true" className="size-1.5 rounded-full bg-status-pending" />
            {pendingCount === 1 ? "1 por confirmar" : `${pendingCount} por confirmar`}
          </Link>
        ) : null}
      </div>
    </section>
  );
}

const coverActionClass =
  "inline-flex min-h-9 items-center gap-2 rounded-[calc(var(--radius)*0.8)] border px-3 text-sm font-medium outline-none transition-colors duration-[var(--motion-duration-hover)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none";

/** "jueves, 2 de octubre" in the tenant's time zone (the browser's when `undefined`). */
function formatToday(timeZone: string | undefined): string {
  return new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone }).format(new Date());
}
