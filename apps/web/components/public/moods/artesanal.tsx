"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { CheckIcon } from "@/components/public/check-icon";
import { FUNNEL_STEPS, stepState } from "@/components/public/funnel-steps";
import { Photo } from "@/components/public/portal-cover-panel";
import { NUMBERED_STEPS } from "@/components/public/portal-header";
import { ServiceCardSkeleton } from "@/components/public/service-card";
import { FOCUS_OUTLINE } from "@/components/public/styles";
import { TenantLogo } from "@/components/public/tenant-logo";
import { initials } from "@/lib/panel-cover";
import { pageDays, pageMonthLabel, pageOfDay } from "@/lib/portal-day-pages";
import { getPortalImages } from "@/lib/portal-images";
import { copy } from "@/lib/public-copy";
import { capitalizeFirst, formatServicePrice, splitSlotsByPartOfDay } from "@/lib/public-format";
import type {
  BookingSummaryProps,
  DayPickerProps,
  PortalChromeStep,
  PortalHeaderProps,
  PortalIntroProps,
  PortalMoodComponents,
  PortalRailProps,
  ResourcePickerProps,
  ServiceListProps,
  SlotPickerProps,
} from "@/types/mood-components";

/**
 * Artesanal, "Taller" (Hito 21e, `docs/hitos/21e_reservas_moods_propuesta.md` §3.2): warm and hand-made, on the
 * Mood's sage palette and Bricolage Grotesque, with the same block of dark ink (`--sidebar*`) the dashboard side
 * bar uses in this Mood.
 *
 * - From 1440px (`layout: "rail"`): an ink {@link ArtesanalRail} on the left with the name, up to two framed photos and
 *   the three steps, each filled with what was chosen and its "Cambiar". It replaces header, photo panel and
 *   summary there.
 * - Below 1440px: an ink {@link Header} band across the page with the steps in a row, and what was chosen in a
 *   card above the step ({@link ChoiceCard}).
 * - Services are soft tiles (thin edge, the Mood's asymmetric corner, no hard offset shadow); days a week of big
 *   tiles (closed days hatched); resources round avatars with initials; hours rounded pills.
 *
 * Contrast: the brand colour is a FILL with `--brand-on-primary` text, or a stroke (the rail's edge, the ring of
 * the chosen avatar); never small brand text. Edges of controls are `--border-strong` or `--ink` (>= 3:1).
 */
const ASYM = "rounded-[var(--radius)_var(--radius)_var(--radius)_var(--radius-corner-accent)]";
const HOVER_LIFT =
  "transition-[transform,border-color,box-shadow] duration-[var(--motion-duration-hover)] ease-[var(--motion-ease-base)] hover:-translate-y-0.5 hover:border-ink hover:shadow-[0_8px_16px_-12px_var(--ink)] motion-reduce:transition-none motion-reduce:hover:translate-y-0";

function Header({ tenant, step }: PortalHeaderProps) {
  return (
    <header className="bg-sidebar text-sidebar-foreground shadow-[inset_0_-4px_0_var(--brand-primary)]">
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-4 px-4 pt-5 pb-6 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {tenant.logoUrl ? <TenantLogo url={tenant.logoUrl} className={cn("size-10 border-transparent", ASYM)} /> : null}
          <p className="mood-heading line-clamp-2 text-[22px] leading-tight [overflow-wrap:anywhere]" title={tenant.name}>
            {tenant.name}
          </p>
        </div>
        {step !== null && step !== 4 ? <RowSteps step={step} /> : null}
      </div>
    </header>
  );
}

/** Numbered dot for a step on ink: filled with the brand when current, a check on light ink when done. */
function StepDot({ n, state, size }: { n: number; state: "done" | "current" | "todo"; size: "sm" | "lg" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full border-[1.5px] font-bold tabular-nums",
        size === "sm" ? "size-5 text-[11px]" : "size-8 text-[13px]",
        state === "current" && "border-brand-primary bg-brand-primary text-brand-on-primary",
        state === "done" && "border-sidebar-foreground bg-sidebar-foreground text-sidebar",
        state === "todo" && "border-current opacity-70",
      )}
    >
      {state === "done" ? <CheckIcon className="mr-0" /> : n}
    </span>
  );
}

function RowSteps({ step }: { step: 1 | 2 | 3 }) {
  return (
    <ol aria-label={copy("header.progressLabel", { n: step })} className="grid grid-cols-3 gap-2 text-[12.5px] sm:flex sm:gap-8">
      {FUNNEL_STEPS.map(({ n, label }) => {
        const state = stepState(n, step);
        return (
          <li key={n} aria-current={state === "current" ? "step" : undefined} className={cn("flex items-center gap-1.5", state === "current" && "font-bold", state === "todo" && "opacity-75")}>
            <StepDot n={n} state={state} size="sm" />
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
    <div className="pt-6 lg:pt-10">
      <h1 className="mood-heading text-[28px] leading-[1.05] text-ink lg:text-[36px]">{copy("step1.h1.short", { tenantName })}</h1>
      <p className="mt-3 max-w-[56ch] text-[15px] text-ink-muted">
        {copy("step1.twoData")} {copy("step1.subtitle")}
      </p>
    </div>
  );
}

function ServiceTiles({ services, onSelect }: ServiceListProps) {
  if (services === null) {
    return (
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          <ServiceCardSkeleton key={i} />
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
      {services.map((service) => {
        const price = formatServicePrice(service.price);
        return (
          <button
            key={service.id}
            type="button"
            onClick={() => onSelect(service)}
            className={cn("flex min-h-32 flex-col justify-between gap-5 border border-border-strong bg-card p-4 text-left text-ink", ASYM, HOVER_LIFT, FOCUS_OUTLINE)}
          >
            <span className="mood-heading line-clamp-3 text-[18px] leading-tight" title={service.name}>
              {service.name}
            </span>
            <span className="flex items-center justify-between gap-2">
              <span className="rounded-full border border-border-strong px-2.5 py-0.5 text-[12.5px] font-medium tabular-nums">
                {copy("service.durationMin", { durationMin: service.durationMin })}
              </span>
              {price ? <span className="mood-heading text-[21px] leading-none tabular-nums">{copy("service.price", { price })}</span> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** A week of big tiles; the selected day is a block of ink with a brand edge, closed days are hatched. */
function WeekTiles({ days, selectedDaysAhead, onSelect, label }: DayPickerProps) {
  const pages = pageDays(days);
  const [page, setPage] = useState(() => pageOfDay(days, selectedDaysAhead));
  const current = pages[Math.min(page, pages.length - 1)] ?? [];
  const arrow = cn(
    "flex size-9 items-center justify-center rounded-full border border-border-strong bg-card font-bold text-ink hover:border-ink disabled:cursor-not-allowed disabled:opacity-40",
    FOCUS_OUTLINE,
  );
  return (
    <div>
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <p aria-hidden="true" className="mood-heading text-[17px] text-ink">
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
      <div role="group" aria-label={label} className="grid grid-cols-7 gap-1 sm:gap-2">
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
                "flex min-h-16 flex-col items-center justify-center rounded-[var(--radius)] border text-[11.5px] leading-tight font-medium",
                FOCUS_OUTLINE,
                selected
                  ? "border-sidebar bg-sidebar text-sidebar-foreground shadow-[inset_0_-4px_0_var(--brand-primary)]"
                  : day.closed
                    ? "border-border bg-[repeating-linear-gradient(135deg,transparent_0_6px,var(--muted)_6px_8px)] text-ink-muted hover:border-ink"
                    : "border-border-strong bg-card text-ink-muted hover:border-ink",
              )}
            >
              <span>{day.isToday ? copy("day.today") : day.weekdayShort}</span>
              <span className={cn("mood-heading text-[20px] leading-tight tabular-nums sm:text-[22px]", selected ? "text-sidebar-foreground" : day.closed ? "font-medium text-ink-muted" : "text-ink")}>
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

/** Round avatars with initials and the name below; the chosen one is ink with a brand ring. */
function ResourceAvatars({ resources, selectedId, onSelect }: ResourcePickerProps) {
  return (
    <div className="flex flex-wrap gap-x-2 gap-y-3">
      {resources.map((resource) => {
        const selected = resource.id === selectedId;
        return (
          <button
            key={resource.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(resource.id)}
            className={cn("group flex w-[84px] flex-col items-center gap-1.5 rounded-[var(--radius)] p-1 text-center text-[13px] text-ink", FOCUS_OUTLINE, selected ? "font-bold" : "font-medium")}
          >
            <span
              aria-hidden="true"
              className={cn(
                "mood-heading flex size-14 items-center justify-center rounded-full border text-[17px]",
                selected
                  ? "border-sidebar bg-sidebar text-sidebar-foreground shadow-[0_0_0_3px_var(--background),0_0_0_5px_var(--brand-primary)]"
                  : "border-border-strong bg-card group-hover:border-ink",
              )}
            >
              {initials(resource.name)}
            </span>
            <span className="line-clamp-2 leading-tight">{resource.name}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Hours as rounded pills, grouped under "Mañana"/"Tarde" when both exist. */
function SlotPills({ slots, selected, onSelect, resourceNameForLabel }: SlotPickerProps) {
  const { morning, afternoon } = splitSlotsByPartOfDay(slots);
  const grouped = morning.length > 0 && afternoon.length > 0;
  const renderPills = (list: string[]) => (
    <div className="flex flex-wrap gap-2">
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
              "inline-flex min-h-11 min-w-[84px] items-center justify-center rounded-full border px-4 text-[15px] font-bold tabular-nums",
              FOCUS_OUTLINE,
              isSelected ? "border-transparent bg-brand-primary text-brand-on-primary" : "border-border-strong bg-card text-ink hover:border-ink",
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
    return renderPills(slots);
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
          <p aria-hidden="true" className="mb-2 text-[13px] font-medium text-ink-muted">
            {copy(key)}
          </p>
          {renderPills(list)}
        </div>
      ))}
    </div>
  );
}

/** Texts shared by the choice card and the rail: what was chosen, in the signed `ticket.*` wording. */
function describeChoice({ service, resource, slot, isToday, dayParts }: Pick<BookingSummaryProps, "service" | "resource" | "slot" | "isToday" | "dayParts">) {
  const price = service ? formatServicePrice(service.price) : null;
  const serviceMeta = service
    ? [copy("service.durationMin", { durationMin: service.durationMin }), price ? copy("service.price", { price }) : null].filter(Boolean).join(" · ")
    : null;
  const when = slot ? (isToday ? copy("ticket.time.value", { time: slot }) : copy("ticket.time.value.futureDate", { time: slot, ...(dayParts ?? {}) })) : null;
  const whenText = when ? (resource ? `${resource.name}, ${when}` : capitalizeFirst(when)) : null;
  return { serviceMeta, whenText };
}

/** Below 1440px: what was chosen, in a card above the step (hidden on step 1, where nothing is chosen yet). */
function ChoiceCard({ step, service, resource, slot, isToday, dayParts, phoneNumber, email, onChangeService, onChangeTime }: BookingSummaryProps) {
  const { serviceMeta, whenText } = describeChoice({ service, resource, slot, isToday, dayParts });
  const change = cn("min-h-11 text-[13px] font-medium text-ink underline underline-offset-4", FOCUS_OUTLINE);
  return (
    <aside aria-label={copy("ticket.title")} className={cn("min-[1440px]:hidden", step === 1 && "hidden")}>
      <div className={cn("flex items-start justify-between gap-3 border border-border bg-card px-4 py-2.5", ASYM)}>
        <div className="min-w-0 py-1.5 text-[13.5px] text-ink">
          <p className="mood-heading line-clamp-2 text-[15px]">{service?.name ?? "—"}</p>
          {serviceMeta ? <p className="text-ink-muted tabular-nums">{serviceMeta}</p> : null}
          {whenText ? <p className="mt-1">{whenText}</p> : null}
          {step === 4 && phoneNumber ? (
            <p className="mt-1 text-ink-muted tabular-nums">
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
            <button type="button" className={change} onClick={onChangeTime}>
              {copy("ticket.change.time.aria")}
            </button>
          ) : null}
        </div>
      </div>
    </aside>
  );
}

/**
 * From 1440px: the ink column. Its content is `sticky` and one viewport tall (same technique as
 * `portal-cover-panel.tsx`), so it fills the screen whatever the form's length. Photos: the first two of
 * `getPortalImages` (cover, then the published landing gallery); none = no photo block, the name carries the
 * column. The steps list is the summary here: a done step shows what was chosen and its "Cambiar".
 */
export function ArtesanalRail({ tenant, step, service, resource, slot, isToday, dayParts, phoneNumber, email, onChangeService, onChangeTime, className }: PortalRailProps) {
  const [failed, setFailed] = useState<readonly string[]>([]);
  const photos = getPortalImages(tenant)
    .filter((url) => !failed.includes(url))
    .slice(0, 2);
  const markFailed = (url: string) => setFailed((prev) => (prev.includes(url) ? prev : [...prev, url]));
  const { serviceMeta, whenText } = describeChoice({ service, resource, slot, isToday, dayParts });
  const change = cn("text-sidebar-foreground underline underline-offset-2", FOCUS_OUTLINE, "focus-visible:outline-sidebar-foreground");

  const values: Record<1 | 2 | 3, ReactNode> = {
    1: service ? (
      <>
        {service.name}
        {serviceMeta ? ` · ${serviceMeta}` : ""}
        {onChangeService ? (
          <>
            {" · "}
            <button type="button" className={change} aria-label={copy("step2.back")} onClick={onChangeService}>
              {copy("step3.change")}
            </button>
          </>
        ) : null}
      </>
    ) : null,
    2: whenText ? (
      <>
        {whenText}
        {onChangeTime ? (
          <>
            {" · "}
            <button type="button" className={change} onClick={onChangeTime}>
              {copy("step3.change")}
            </button>
          </>
        ) : null}
      </>
    ) : null,
    3:
      step === 4 && phoneNumber ? (
        <span className="tabular-nums">
          {phoneNumber}
          {email ? <span className="block break-all">{email}</span> : null}
        </span>
      ) : null,
  };
  const current: PortalChromeStep = step;

  return (
    <div className={cn("relative bg-sidebar text-sidebar-foreground shadow-[inset_-5px_0_0_var(--brand-primary)]", className)}>
      <div className="sticky top-0 flex max-h-svh min-h-svh flex-col gap-6 overflow-y-auto px-8 pt-8 pb-7">
        <div className="flex min-w-0 items-center gap-3">
          {tenant.logoUrl ? <TenantLogo url={tenant.logoUrl} className={cn("size-11 border-transparent", ASYM)} /> : null}
          <p className="mood-heading line-clamp-3 text-[26px] leading-[1.05] [overflow-wrap:anywhere]" title={tenant.name}>
            {tenant.name}
          </p>
        </div>

        {photos.length > 0 ? (
          <div aria-hidden="true" className={cn("grid h-56 shrink-0 gap-1.5", photos.length === 2 && "grid-cols-[3fr_2fr]")}>
            {photos.map((url) => (
              <Photo key={url} url={url} onFail={markFailed} className={ASYM} />
            ))}
          </div>
        ) : null}

        {current !== null ? (
          <ol aria-label={current <= NUMBERED_STEPS ? copy("header.progressLabel", { n: current }) : copy("ticket.title")} className="flex flex-col">
            {FUNNEL_STEPS.map(({ n, label, hint }) => {
              const state = current === 4 ? "done" : stepState(n, current);
              const value = values[n];
              return (
                <li
                  key={n}
                  aria-current={state === "current" ? "step" : undefined}
                  className="grid grid-cols-[32px_minmax(0,1fr)] gap-3 border-t border-sidebar-border py-3.5"
                >
                  <StepDot n={n} state={state} size="lg" />
                  <div className="min-w-0">
                    <p className={cn("mood-heading text-[16px] leading-tight", state === "todo" && "opacity-75")}>
                      {copy(label)}
                      {state === "done" ? <span className="sr-only">, {copy("steps.done")}</span> : null}
                    </p>
                    <p className={cn("mt-0.5 text-[13px] leading-snug", state === "todo" || !value ? "opacity-75" : "")}>{value ?? copy(hint)}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        ) : null}

        <p className="mt-auto text-[12.5px] leading-snug opacity-80">{copy("header.trustLine")}</p>
      </div>
    </div>
  );
}

export const artesanalPortal: PortalMoodComponents = {
  Header,
  Intro,
  ServiceList: ServiceTiles,
  DayPicker: WeekTiles,
  ResourcePicker: ResourceAvatars,
  SlotPicker: SlotPills,
  Summary: ChoiceCard,
  summaryPlacement: "aside",
  layout: { kind: "rail", Rail: ArtesanalRail },
};
