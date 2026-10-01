"use client";

import Link from "next/link";
import { PortalLink } from "@/components/dashboard/portal-link";
import { buildDayLede, getNextStart } from "@/lib/day-overview";
import type { DashboardMoodComponents, DayOverviewProps } from "@/types/mood-components";

/**
 * Editorial ("revista", Hito 20a): the day is read, not scanned. One sentence says what matters ("Tienes 6
 * reservas hoy y 2 esperan tu respuesta…"), the Agenda follows as the body, and the three figures sit in
 * the margin (below it on a phone). Day 1 is a short setup checklist with what is already done ticked.
 */
function DayOverview({ bookings, isToday, kpis, setup, portalSlug, agenda }: DayOverviewProps) {
  if (!setup.hasAnyBooking) {
    return <SetupChecklist setup={setup} portalSlug={portalSlug} />;
  }
  const lede = buildDayLede({
    bookingsCount: kpis.todayBookingsCount,
    pendingCount: kpis.pendingConfirmationCount,
    nextStart: getNextStart(bookings, isToday),
    isToday,
  });
  return (
    <div className="space-y-8">
      <p className="mood-heading max-w-[32ch] text-[26px] leading-snug text-ink normal-case sm:text-[30px]">{lede}</p>
      <div className="grid gap-8 lg:grid-cols-[1fr_14rem]">
        <div className="min-w-0">{agenda}</div>
        <aside aria-label="Cifras del día" className="lg:border-l lg:border-border lg:pl-6">
          <dl className="grid grid-cols-3 gap-4 border-t border-border pt-4 lg:grid-cols-1 lg:gap-6 lg:border-t-0 lg:pt-0">
            <Figure label={isToday ? "Pendientes de hoy" : "Pendientes de este día"} value={String(kpis.pendingConfirmationCount)} />
            <Figure label={isToday ? "Reservas de hoy" : "Reservas del día"} value={String(kpis.todayBookingsCount)} />
            <Figure label={isToday ? "Ingresos proyectados hoy" : "Ingresos proyectados del día"} value={kpis.projectedRevenueToday.toFixed(2)} />
          </dl>
        </aside>
      </div>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    // `dt` first in the DOM (valid `<dl>` grouping), shown under the figure.
    <div className="flex min-w-0 flex-col-reverse gap-1">
      <dt className="text-[13px] leading-snug text-ink-muted">{label}</dt>
      <dd className="mood-figure text-3xl text-ink">{value}</dd>
    </div>
  );
}

/** Day 1: the three things that stand between the tenant and its first booking, in order. */
function SetupChecklist({ setup, portalSlug }: Pick<DayOverviewProps, "setup" | "portalSlug">) {
  const steps = [
    { done: setup.servicesCount > 0, title: "Crea los servicios que ofreces", href: "/services", cta: "Ir a Servicios" },
    { done: setup.resourcesCount > 0, title: "Añade a quien los atiende", href: "/resources", cta: "Ir a Recursos" },
  ];
  return (
    <section className="max-w-[640px]">
      <h2 className="mood-heading text-[28px] leading-tight text-ink normal-case">Tu primera reserva, en tres pasos</h2>
      <ol className="mt-6 border-b border-border">
        {steps.map((step, index) => (
          <li key={step.href} className="flex items-baseline gap-4 border-t border-border py-4">
            <StepMark done={step.done} n={index + 1} />
            <div className="min-w-0 flex-1">
              <p className={step.done ? "text-ink-muted line-through" : "text-ink"}>{step.title}</p>
              {step.done ? <p className="sr-only">Hecho</p> : null}
            </div>
            {!step.done ? (
              <Link href={step.href} className="shrink-0 text-sm font-medium text-ink underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                {step.cta}
              </Link>
            ) : null}
          </li>
        ))}
        <li className="flex items-baseline gap-4 border-t border-border py-4">
          <StepMark done={false} n={3} />
          <div className="min-w-0 flex-1">
            <p className="text-ink">Comparte el enlace de tu página de reservas</p>
            {portalSlug ? (
              <div className="mt-3">
                <PortalLink slug={portalSlug} />
              </div>
            ) : null}
          </div>
        </li>
      </ol>
    </section>
  );
}

function StepMark({ done, n }: { done: boolean; n: number }) {
  return (
    <span aria-hidden="true" className="mood-figure w-6 shrink-0 text-lg text-ink-muted">
      {done ? "✓" : n}
    </span>
  );
}

export const editorialDashboard: DashboardMoodComponents = { DayOverview };
