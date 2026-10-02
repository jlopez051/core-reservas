"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { CheckIcon } from "@/components/public/check-icon";
import { FUNNEL_STEPS, stepState } from "@/components/public/funnel-steps";
import { ServiceCardSkeleton } from "@/components/public/service-card";
import { FOCUS_OUTLINE, HOVER_TINT, PAGE_CONTAINER } from "@/components/public/styles";
import { TenantLogo } from "@/components/public/tenant-logo";
import { initials } from "@/lib/panel-cover";
import { pageDays, pageMonthLabel, pageOfDay } from "@/lib/portal-day-pages";
import { copy } from "@/lib/public-copy";
import { capitalizeFirst, formatServicePrice, splitSlotsByPartOfDay } from "@/lib/public-format";
import type {
  BookingSummaryProps,
  DayPickerProps,
  PortalHeaderProps,
  PortalIntroProps,
  PortalMoodComponents,
  ResourcePickerProps,
  ServiceListProps,
  SlotPickerProps,
} from "@/types/mood-components";

/**
 * Contemporáneo, "Mostrador" (Hito 21e, `docs/hitos/21e_reservas_moods_propuesta.md` §3.1): a clean, precise
 * tool on the Mood's graphite palette and Instrument Sans. Replaces the Hito 12 "Recibo" pieces (monospaced
 * receipt with a torn edge, mono durations and prices, one box per service).
 *
 * - Header: logo, name and a step indicator with named steps. With `layout: "column"` it sits at the top of the
 *   form column from 1440px, so it lines up with the form instead of floating over the photos.
 * - Services: ONE list with dividers; the whole row is the button; price right-aligned in tabular figures.
 * - Days: one week of seven tiles with arrows between weeks (`lib/portal-day-pages.ts`), never a cut-off strip.
 * - Resources: a segmented control with initials. Hours: a grid grouped by morning and afternoon.
 * - Summary: a plain card from 1024px ("Tu solicitud", the signed `ticket.*` labels, total "En el negocio");
 *   below 1024px a single line above the step with its "Cambiar" actions.
 *
 * The brand colour is only a FILL of what is selected (day, hour) with `--brand-on-primary` text, never small
 * brand text on the surface (`10a` R1). Every control edge is `--border-strong` (>= 3:1, WCAG 1.4.11).
 */

function Header({ tenant, step }: PortalHeaderProps) {
  return (
    <header className="border-b border-border bg-surface">
      <div className={cn(PAGE_CONTAINER, "flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6 lg:py-4")}>
        <div className="flex min-w-0 items-center gap-3">
          {tenant.logoUrl ? <TenantLogo url={tenant.logoUrl} className="size-10 rounded-md" /> : null}
          <div className="min-w-0">
            <p className="line-clamp-2 text-[15px] leading-tight font-semibold text-ink" title={tenant.name}>
              {tenant.name}
            </p>
            {step !== null && step >= 2 ? <p className="mt-0.5 text-[13px] leading-snug text-ink-muted">{copy("header.trustLine")}</p> : null}
          </div>
        </div>
        {step !== null && step !== 4 ? <StepIndicator step={step} /> : null}
      </div>
    </header>
  );
}

/** Numbered steps with names: a row of circles from 640px, three labelled bars on narrow screens. */
function StepIndicator({ step }: { step: 1 | 2 | 3 }) {
  return (
    <ol aria-label={copy("header.progressLabel", { n: step })} className="grid shrink-0 grid-cols-3 gap-2 sm:flex sm:items-center sm:gap-2.5">
      {FUNNEL_STEPS.map(({ n, label }) => {
        const state = stepState(n, step);
        return (
          <li
            key={n}
            aria-current={state === "current" ? "step" : undefined}
            className={cn(
              "flex items-center gap-2 text-[12.5px] whitespace-nowrap sm:text-[13px]",
              "border-t-[3px] pt-1 sm:border-t-0 sm:pt-0",
              state === "todo" ? "border-border text-ink-muted" : "border-ink text-ink",
              state === "current" && "font-semibold",
              // The connector between two circles (desktop only).
              n > 1 && "sm:before:mr-0.5 sm:before:h-px sm:before:w-6 sm:before:bg-border-strong sm:before:content-['']",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "hidden size-[22px] items-center justify-center rounded-full border text-[12px] tabular-nums sm:flex",
                state === "current" && "border-ink bg-ink text-surface",
                state === "done" && "border-ink text-ink",
                state === "todo" && "border-border-strong text-ink-muted",
              )}
            >
              {state === "done" ? <CheckIcon className="mr-0" /> : n}
            </span>
            {copy(label)}
            {state === "done" ? <span className="sr-only">, {copy("steps.done")}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

function Intro({ tenantName }: PortalIntroProps) {
  return (
    <div className="pt-5 lg:pt-8">
      <h1 className="text-[26px] leading-[1.15] font-semibold tracking-[-0.02em] text-ink lg:text-[30px]">
        {copy("step1.h1.short", { tenantName })}
      </h1>
      <p className="mt-2 max-w-[60ch] text-sm text-ink-muted">
        {copy("step1.twoData")} {copy("step1.subtitle")}
      </p>
    </div>
  );
}

/** One bordered list; every row is a full-width button with the name, its duration and the price. */
function ServiceList({ services, onSelect }: ServiceListProps) {
  if (services === null) {
    return (
      <div className="flex flex-col gap-2">
        {Array.from({ length: 3 }, (_, i) => (
          <ServiceCardSkeleton key={i} />
        ))}
      </div>
    );
  }
  return (
    <ul className="overflow-hidden rounded-[var(--radius)] border border-border-strong bg-surface">
      {services.map((service) => {
        const price = formatServicePrice(service.price);
        return (
          <li key={service.id} className="border-border not-first:border-t">
            <button
              type="button"
              onClick={() => onSelect(service)}
              className={cn(
                "grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 px-4 py-3 text-left transition-colors active:bg-muted",
                HOVER_TINT,
                // Inset outline: the list clips its rows' corners, an offset outline would be cut off.
                "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink",
              )}
            >
              <span className="min-w-0">
                <span className="line-clamp-2 text-[15px] font-semibold text-ink" title={service.name}>
                  {service.name}
                </span>
                <span className="text-[13px] text-ink-muted tabular-nums">{copy("service.durationMin", { durationMin: service.durationMin })}</span>
              </span>
              {price ? <span className="text-[15px] font-semibold text-ink tabular-nums">{copy("service.price", { price })}</span> : <span />}
              <span aria-hidden="true" className="text-lg leading-none text-ink-muted">
                ›
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** A week of seven tiles; the arrows move a whole week and the month heading follows. */
function WeekPicker({ days, selectedDaysAhead, onSelect, label }: DayPickerProps) {
  const pages = pageDays(days);
  const [page, setPage] = useState(() => pageOfDay(days, selectedDaysAhead));
  const current = pages[Math.min(page, pages.length - 1)] ?? [];
  const arrow = cn(
    "flex size-9 items-center justify-center rounded-md border border-border-strong bg-surface text-ink disabled:cursor-not-allowed disabled:opacity-40",
    HOVER_TINT,
    FOCUS_OUTLINE,
  );
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <p aria-hidden="true" className="text-[15px] font-semibold text-ink">
          {pageMonthLabel(current)}
        </p>
        {pages.length > 1 ? (
          <div className="flex gap-1.5">
            <button type="button" className={arrow} aria-label={copy("day.prevWeek")} disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
              <span aria-hidden="true">‹</span>
            </button>
            <button
              type="button"
              className={arrow}
              aria-label={copy("day.nextWeek")}
              disabled={page >= pages.length - 1}
              onClick={() => setPage((p) => p + 1)}
            >
              <span aria-hidden="true">›</span>
            </button>
          </div>
        ) : null}
      </div>
      <div role="group" aria-label={label} className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {current.map((day) => {
          const selected = day.daysAhead === selectedDaysAhead;
          return (
            <button
              key={day.daysAhead}
              type="button"
              aria-pressed={selected}
              aria-label={`${day.weekday} ${day.day} de ${day.month}${day.closed ? `, ${copy("day.closed").toLowerCase()}` : ""}`}
              onClick={() => onSelect(day.daysAhead)}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center rounded-md border text-[12px] leading-tight transition-colors",
                FOCUS_OUTLINE,
                selected
                  ? "border-transparent bg-brand-primary text-brand-on-primary"
                  : day.closed
                    ? cn("border-dashed border-border-strong bg-transparent text-ink-muted", HOVER_TINT)
                    : cn("border-border-strong bg-surface text-ink-muted", HOVER_TINT),
              )}
            >
              <span>{day.isToday ? copy("day.today") : day.weekdayShort}</span>
              <span className={cn("text-[17px] tabular-nums", selected ? "font-semibold text-brand-on-primary" : day.closed ? "text-ink-muted" : "font-semibold text-ink")}>
                {day.day}
              </span>
            </button>
          );
        })}
      </div>
      <p aria-hidden="true" className="mt-2 text-[13px] text-ink-muted">
        {capitalizeFirst(label)}
      </p>
    </div>
  );
}

/** Segmented control: initials and name; the selected segment is raised with a stronger edge and a check. */
function ResourceSegments({ resources, selectedId, onSelect }: ResourcePickerProps) {
  return (
    <div className="inline-flex max-w-full flex-wrap gap-0.5 rounded-[var(--radius)] border border-border-strong bg-surface p-[3px]">
      {resources.map((resource) => {
        const selected = resource.id === selectedId;
        return (
          <button
            key={resource.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(resource.id)}
            className={cn(
              "inline-flex min-h-10 items-center gap-2 rounded-[calc(var(--radius)*0.75)] py-1 pr-3 pl-1.5 text-sm font-medium whitespace-nowrap text-ink transition-colors",
              FOCUS_OUTLINE,
              selected ? "bg-muted shadow-[inset_0_0_0_1px_var(--ink)]" : HOVER_TINT,
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold",
                selected ? "border-ink bg-ink text-surface" : "border-border bg-muted text-ink-muted",
              )}
            >
              {selected ? <CheckIcon className="mr-0" /> : initials(resource.name)}
            </span>
            {resource.name}
          </button>
        );
      })}
    </div>
  );
}

/** Hours in a grid (4 columns, 5 from 640px), grouped under "Mañana"/"Tarde" when both exist. */
function SlotGrid({ slots, selected, onSelect, resourceNameForLabel }: SlotPickerProps) {
  const { morning, afternoon } = splitSlotsByPartOfDay(slots);
  const grouped = morning.length > 0 && afternoon.length > 0;
  const renderGrid = (list: string[]) => (
    <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-5">
      {list.map((slot) => {
        const isSelected = slot === selected;
        return (
          <button
            key={slot}
            type="button"
            aria-pressed={isSelected}
            aria-label={resourceNameForLabel ? `${slot}, ${resourceNameForLabel}` : undefined}
            onClick={() => onSelect(slot)}
            className={cn(
              "flex min-h-11 items-center justify-center rounded-md border text-[15px] font-medium tabular-nums transition-colors",
              FOCUS_OUTLINE,
              isSelected ? "border-transparent bg-brand-primary text-brand-on-primary" : cn("border-border-strong bg-surface text-ink", HOVER_TINT),
            )}
          >
            {isSelected ? <CheckIcon /> : null}
            {slot}
          </button>
        );
      })}
    </div>
  );
  if (!grouped) {
    return renderGrid(slots);
  }
  return (
    <div className="flex flex-col gap-4">
      {(
        [
          ["step2.group.morning", morning],
          ["step2.group.afternoon", afternoon],
        ] as const
      ).map(([key, list]) => (
        <div key={key} role="group" aria-label={copy(key)}>
          <p aria-hidden="true" className="mb-1.5 text-[12.5px] font-medium text-ink-muted">
            {copy(key)}
          </p>
          {renderGrid(list)}
        </div>
      ))}
    </div>
  );
}

/**
 * "Tu solicitud": a card with the signed `ticket.*` rows from 1024px (pending rows show a dash), a single
 * line with the filled values and their "Cambiar" below 1024px (hidden on step 1, where nothing is chosen).
 * Not an `aria-live` region: the focus already moves to each step's heading.
 */
function SummaryCard({ step, service, resource, slot, isToday, dayParts, phoneNumber, email, onChangeService, onChangeTime }: BookingSummaryProps) {
  const price = service ? formatServicePrice(service.price) : null;
  const priceText = price ? copy("service.price", { price }) : null;
  const when = slot
    ? isToday
      ? copy("ticket.time.value", { time: slot })
      : copy("ticket.time.value.futureDate", { time: slot, ...(dayParts ?? {}) })
    : null;
  const whenText = when ? (resource ? `${resource.name} · ${when}` : capitalizeFirst(when)) : null;
  const change = cn("min-h-11 text-left text-[13px] text-ink underline underline-offset-2", FOCUS_OUTLINE);

  const rows: { label: string; value: string | null; extra?: string | null; onChange: (() => void) | null; changeAria: string }[] = [
    {
      label: copy("ticket.service"),
      value: service ? `${service.name} · ${copy("service.durationMin", { durationMin: service.durationMin })}` : null,
      onChange: onChangeService,
      changeAria: copy("step2.back"),
    },
    { label: copy("ticket.time"), value: whenText, onChange: onChangeTime, changeAria: copy("ticket.change.time.aria") },
  ];

  return (
    <aside aria-label={copy("ticket.title")} className={cn(step === 1 && "hidden lg:block")}>
      {/* Below 1024px: one line. */}
      <div className="flex items-start justify-between gap-3 rounded-[var(--radius)] border border-border bg-surface px-3.5 py-2 lg:hidden">
        <div className="min-w-0 py-1.5 text-[13px] text-ink">
          {service ? (
            <p>
              <span className="font-semibold">{service.name}</span>
              <span className="text-ink-muted tabular-nums">
                {" · "}
                {copy("service.durationMin", { durationMin: service.durationMin })}
                {priceText ? ` · ${priceText}` : ""}
              </span>
            </p>
          ) : null}
          {whenText ? <p className="mt-0.5">{whenText}</p> : null}
          {step === 4 && phoneNumber ? (
            <p className="mt-0.5 text-ink-muted tabular-nums">
              {phoneNumber}
              {email ? <span className="block break-all">{email}</span> : null}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-end">
          {onChangeService ? (
            <button type="button" className={change} aria-label={copy("step2.back")} onClick={onChangeService}>
              {copy("step3.change")}
            </button>
          ) : null}
          {onChangeTime ? (
            <button type="button" className={change} aria-label={copy("ticket.change.time.aria")} onClick={onChangeTime}>
              {copy("ticket.change.time.aria")}
            </button>
          ) : null}
        </div>
      </div>

      {/* From 1024px: the card. */}
      <div className="hidden rounded-[var(--radius)] border border-border bg-surface p-4 lg:block">
        <p className="text-[13px] font-semibold text-ink">{copy("ticket.title")}</p>
        <dl className="mt-3 border-t border-border">
          {rows.map((row) => (
            <div key={row.label} aria-hidden={row.value === null || undefined} className="grid grid-cols-[76px_minmax(0,1fr)] gap-x-3 py-2.5 text-[13px]">
              <dt className="text-ink-muted">{row.label}</dt>
              <dd className="min-w-0">
                <span className={cn("block", row.value ? "font-medium text-ink" : "text-ink-muted")}>{row.value ?? "—"}</span>
                {row.onChange ? (
                  <button type="button" className={cn(change, "min-h-8")} aria-label={row.changeAria} onClick={row.onChange}>
                    {copy("step3.change")}
                  </button>
                ) : null}
              </dd>
            </div>
          ))}
          <div aria-hidden={step !== 4 || !phoneNumber || undefined} className="grid grid-cols-[76px_minmax(0,1fr)] gap-x-3 py-2.5 text-[13px]">
            <dt className="text-ink-muted">{copy("ticket.contact")}</dt>
            <dd className="min-w-0">
              {step === 4 && phoneNumber ? (
                <>
                  <span className="block font-medium text-ink tabular-nums">{phoneNumber}</span>
                  {email ? <span className="block break-all text-ink-muted">{email}</span> : null}
                </>
              ) : (
                <span className="text-ink-muted">—</span>
              )}
            </dd>
          </div>
        </dl>
        {priceText ? (
          <div className="mt-1 flex items-baseline justify-between border-t border-border pt-3 text-[13px]">
            <span className="text-ink-muted">{copy("summary.total")}</span>
            <span className="text-[15px] font-semibold text-ink tabular-nums">{priceText}</span>
          </div>
        ) : null}
      </div>
    </aside>
  );
}

export const contemporaneoPortal: PortalMoodComponents = {
  Header,
  Intro,
  ServiceList,
  DayPicker: WeekPicker,
  ResourcePicker: ResourceSegments,
  SlotPicker: SlotGrid,
  Summary: SummaryCard,
  summaryPlacement: "aside",
  layout: { kind: "column" },
};
