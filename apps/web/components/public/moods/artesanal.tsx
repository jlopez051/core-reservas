"use client";

import { cn } from "@/lib/utils";
import { CheckIcon } from "@/components/public/check-icon";
import { NUMBERED_STEPS } from "@/components/public/portal-header";
import { ServiceCardSkeleton } from "@/components/public/service-card";
import { FOCUS_OUTLINE } from "@/components/public/styles";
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
 * Artesanal ("fichas", Hito 20a): every choice is a physical object. Services are tiles with a 2px ink edge
 * and a solid offset shadow, days are folder tabs, hours are tear-off stubs, the summary is a ticket with a
 * perforation and a price stamp. The header is a solid block of the Mood's dark ink (Hito 21a: it used to be
 * the tenant's colour, which turned the page blue for a blue tenant), with a brand-coloured bottom edge.
 *
 * Contrast: the brand colour is a FILL with `--brand-on-primary` text (`getAccessibleBrandColors()` picks
 * black/white for >= 4.5:1), or a stroke; never small brand-coloured text on the surface. The 2px edges are
 * `--ink`, so every control boundary is far above 3:1 (WCAG 1.4.11).
 *
 * The asymmetric corner reads `--radius-corner-accent` + `--radius` (base tokens, see `app/globals.css`).
 */
const ASYM = "rounded-[var(--radius-corner-accent)_var(--radius)_var(--radius)_var(--radius)]";
const OBJECT_SHADOW = "shadow-[3px_3px_0_var(--ink)]";

function Header({ tenant, step }: PortalHeaderProps) {
  const numbered = step !== null && step <= NUMBERED_STEPS;
  return (
    <header className="bg-muted px-3 pt-3 sm:px-4">
      {/* `--sidebar*` are the Mood's ink-block tokens (the same block as the dashboard side bar). */}
      <div
        className={cn(
          "mx-auto w-full max-w-[960px] bg-sidebar px-5 pt-6 pb-5 text-sidebar-foreground shadow-[inset_0_-4px_0_var(--brand-primary)]",
          ASYM,
        )}
      >
        <p className="mood-heading line-clamp-3 text-2xl leading-tight [overflow-wrap:anywhere]" title={tenant.name}>
          {tenant.name}
        </p>
        {step !== null && step >= 2 ? <p className="mt-2 text-[13px] leading-snug opacity-90">{copy("header.trustLine")}</p> : null}
        {numbered ? (
          <div
            role="progressbar"
            aria-valuenow={step}
            aria-valuemin={1}
            aria-valuemax={NUMBERED_STEPS}
            aria-label={copy("header.progressLabel", { n: step })}
            className="mt-4 flex gap-1.5"
          >
            {Array.from({ length: NUMBERED_STEPS }, (_, i) => (
              <span
                key={i}
                aria-hidden="true"
                className={cn("h-1.5 w-7 rounded-full bg-current", i < step ? "opacity-100" : "opacity-35")}
              />
            ))}
          </div>
        ) : null}
      </div>
    </header>
  );
}

function Intro({ tenantName }: PortalIntroProps) {
  return (
    <div className="pt-6 lg:pt-8">
      <h1 className="text-[22px] leading-[1.2] font-bold text-ink lg:text-[28px]">{copy("step1.h1", { tenantName })}</h1>
      <p className="mt-2 text-sm text-ink-muted">{copy("step1.subtitle")}</p>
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
    <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
      {services.map((service) => {
        const price = formatServicePrice(service.price);
        return (
          <button
            key={service.id}
            type="button"
            onClick={() => onSelect(service)}
            className={cn(
              "flex min-h-28 flex-col justify-between gap-3 border-2 border-ink bg-surface p-3 text-left text-ink",
              "transition-transform duration-[var(--motion-duration-hover)] ease-[var(--motion-ease-base)] hover:-translate-x-px hover:-translate-y-px active:translate-x-0.5 active:translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-0",
              ASYM,
              OBJECT_SHADOW,
              FOCUS_OUTLINE,
            )}
          >
            <span className="line-clamp-3 text-[15px] leading-snug font-semibold" title={service.name}>
              {service.name}
            </span>
            <span className="flex items-end justify-between gap-2">
              <span className="mood-figure rounded-full border-[1.5px] border-current px-2 py-0.5 text-[11px] normal-case">
                {copy("service.durationMin", { durationMin: service.durationMin })}
              </span>
              {price ? <span className="mood-figure text-lg">{copy("service.price", { price })}</span> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Folder tabs; the selected one is filled and taller, as if pulled out of the drawer. */
function FolderTabs({ days, selectedDaysAhead, onSelect, label }: DayPickerProps) {
  return (
    <div>
      <div role="group" aria-label={label} className="-mx-1 flex snap-x items-end gap-1 overflow-x-auto px-1 pt-1">
        {days.map((day) => {
          const selected = day.daysAhead === selectedDaysAhead;
          return (
            <button
              key={day.daysAhead}
              type="button"
              aria-pressed={selected}
              aria-label={`${day.weekday} ${day.day} de ${day.month}${day.closed ? `, ${copy("day.closed").toLowerCase()}` : ""}`}
              onClick={() => onSelect(day.daysAhead)}
              className={cn(
                "mood-figure flex w-14 shrink-0 snap-start flex-col items-center rounded-t-lg border-2 border-b-0 border-ink text-[11px] leading-tight transition-[padding] motion-reduce:transition-none",
                FOCUS_OUTLINE,
                selected ? "bg-brand-primary pt-2 pb-3 text-brand-on-primary" : "bg-surface pt-1.5 pb-1.5 text-ink",
                day.closed && !selected && "opacity-45",
              )}
            >
              <span className="uppercase">{day.isToday ? copy("day.today") : day.weekdayShort}</span>
              <span className="text-base">{day.day}</span>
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

function ResourceChips({ resources, selectedId, onSelect }: ResourcePickerProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {resources.map((resource) => {
        const selected = resource.id === selectedId;
        return (
          <button
            key={resource.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(resource.id)}
            className={cn(
              "inline-flex min-h-11 items-center border-2 border-ink px-4 text-sm font-semibold",
              ASYM,
              FOCUS_OUTLINE,
              selected ? "bg-ink text-surface" : "bg-surface text-ink",
            )}
          >
            {selected ? <CheckIcon /> : null}
            {resource.name}
          </button>
        );
      })}
    </div>
  );
}

function SlotStubs({ slots, selected, onSelect, resourceNameForLabel }: SlotPickerProps) {
  const { morning, afternoon } = splitSlotsByPartOfDay(slots);
  const grouped = morning.length > 0 && afternoon.length > 0;
  const renderStubs = (list: string[]) => (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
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
              "grid min-h-11 grid-cols-[auto_1fr] items-stretch overflow-hidden rounded-md text-left",
              FOCUS_OUTLINE,
              isSelected ? "border-2 border-ink bg-brand-primary text-brand-on-primary" : "border-[1.5px] border-dashed border-border-strong bg-surface text-ink",
            )}
          >
            <span className={cn("mood-figure flex items-center px-3 text-base", isSelected ? "border-r-2 border-ink" : "border-r-[1.5px] border-dashed border-border-strong")}>
              {slot}
            </span>
            <span className="flex items-center justify-end px-2">{isSelected ? <CheckIcon /> : null}</span>
          </button>
        );
      })}
    </div>
  );
  if (!grouped) {
    return renderStubs(slots);
  }
  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label={copy("step2.group.morning")}>
        <p aria-hidden="true" className="mood-heading mb-2 text-[12px] text-ink-muted">
          {copy("step2.group.morning")}
        </p>
        {renderStubs(morning)}
      </div>
      <div role="group" aria-label={copy("step2.group.afternoon")}>
        <p aria-hidden="true" className="mood-heading mb-2 text-[12px] text-ink-muted">
          {copy("step2.group.afternoon")}
        </p>
        {renderStubs(afternoon)}
      </div>
    </div>
  );
}

/** The ticket: what was chosen above a perforation, the "Cambiar" actions below it; price as a stamp. */
function Ticket({ step, service, resource, slot, isToday, dayParts, phoneNumber, email, onChangeService, onChangeTime }: BookingSummaryProps) {
  const price = service ? formatServicePrice(service.price) : null;
  const when = slot
    ? isToday
      ? copy("ticket.time.value", { time: slot })
      : copy("ticket.time.value.futureDate", { time: slot, ...(dayParts ?? {}) })
    : null;
  const linkButton = cn("min-h-11 text-sm font-semibold text-ink underline underline-offset-4", FOCUS_OUTLINE);

  return (
    <aside
      aria-label={copy("ticket.title")}
      className={cn("relative border-2 border-ink bg-surface", ASYM, OBJECT_SHADOW, step === 1 && "hidden lg:block")}
    >
      <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3">
        <div className="min-w-0">
          <p className="mood-heading text-[12px] text-ink-muted">{copy("ticket.title")}</p>
          <p className="mt-1 line-clamp-2 text-[15px] font-semibold text-ink">{service?.name ?? "—"}</p>
          {when ? (
            <p className="mt-0.5 text-sm text-ink">{resource ? `${resource.name}, ${when}` : capitalizeFirst(when)}</p>
          ) : null}
          {step === 4 && phoneNumber ? (
            <p className="mt-1 text-sm text-ink-muted">
              <span className="font-mono tabular-nums">{phoneNumber}</span>
              {email ? <span className="block break-all">{email}</span> : null}
            </p>
          ) : null}
        </div>
        {price ? (
          <span className="mood-figure shrink-0 -rotate-6 rounded-sm border-2 border-current px-2 py-0.5 text-[13px] text-ink">
            {copy("service.price", { price })}
          </span>
        ) : null}
      </div>
      {onChangeService || onChangeTime ? (
        <>
          <div aria-hidden="true" className="border-t-2 border-dashed border-border-strong" />
          <div className="flex flex-wrap gap-x-5 px-4 py-1">
            {onChangeService ? (
              <button type="button" className={linkButton} onClick={onChangeService}>
                {copy("step2.back")}
              </button>
            ) : null}
            {onChangeTime ? (
              <button type="button" className={linkButton} onClick={onChangeTime}>
                {copy("ticket.change.time.aria")}
              </button>
            ) : null}
          </div>
        </>
      ) : null}
    </aside>
  );
}

export const artesanalPortal: PortalMoodComponents = {
  Header,
  Intro,
  ServiceList: ServiceTiles,
  DayPicker: FolderTabs,
  ResourcePicker: ResourceChips,
  SlotPicker: SlotStubs,
  Summary: Ticket,
  summaryPlacement: "aside",
};
