"use client";

import { cn } from "@/lib/utils";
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
 * Editorial ("revista", Hito 20a): one centred reading column, the tenant's name as a typographic cover,
 * services as an index with the price in the margin, one day per screen with the hours set as large text,
 * and the summary written as a sentence under the step instead of a receipt beside it.
 *
 * Contrast: the brand colour is only used as TEXT at display size (>= 24px, WCAG large text, 3:1) or as a
 * 2px rule; `getAccessibleBrandColors()` already guarantees >= 3:1 against the surface. Body text stays ink.
 */
function Header({ tenant, step }: PortalHeaderProps) {
  const numbered = step !== null && step <= NUMBERED_STEPS;
  return (
    <header className="border-b border-border bg-surface">
      {/* From 1440px the page is split (cover left, 960px form column right): centre the masthead over the
          form column, not over the viewport, so it lines up with the 640px reading column below. */}
      <div className="mx-auto w-full max-w-[640px] px-4 pt-8 pb-5 sm:px-6 min-[1440px]:mr-[160px] min-[1440px]:ml-auto min-[1440px]:px-0!">
        <p
          className="mood-heading text-[40px] leading-none text-brand-primary [overflow-wrap:anywhere] sm:text-5xl"
          title={tenant.name}
        >
          {tenant.name}
        </p>
        <div className="mt-4 flex items-baseline justify-between gap-3 text-[13px] text-ink-muted">
          <span>{copy("header.trustLine")}</span>
          {numbered ? <span className="shrink-0 whitespace-nowrap">{copy("header.progressLabel", { n: step })}</span> : null}
        </div>
      </div>
      {numbered ? (
        <div
          role="progressbar"
          aria-valuenow={step}
          aria-valuemin={1}
          aria-valuemax={NUMBERED_STEPS}
          aria-label={copy("header.progressLabel", { n: step })}
          className="h-0.5 w-full bg-border"
        >
          <div
            className="h-full bg-brand-primary transition-[width] duration-[var(--motion-duration-base)] ease-[var(--motion-ease-base)] motion-reduce:transition-none"
            style={{ width: `${(step / NUMBERED_STEPS) * 100}%` }}
          />
        </div>
      ) : null}
    </header>
  );
}

function Intro({ tenantName }: PortalIntroProps) {
  return (
    <div className="pt-8">
      <h1 className="mood-heading text-[26px] leading-[1.2] text-ink lg:text-[30px]">{copy("step1.h1", { tenantName })}</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">{copy("step1.subtitle")}</p>
    </div>
  );
}

function ServiceIndex({ services, onSelect }: ServiceListProps) {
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
    <ul className="border-b border-border">
      {services.map((service) => {
        const price = formatServicePrice(service.price);
        return (
          <li key={service.id} className="border-t border-border">
            <button
              type="button"
              onClick={() => onSelect(service)}
              className={cn("group flex min-h-16 w-full flex-col gap-1 py-4 text-left", FOCUS_OUTLINE)}
            >
              <span className="flex w-full items-baseline gap-2">
                <span className="mood-heading min-w-0 text-xl leading-snug text-ink group-hover:text-brand-primary group-hover:underline group-hover:underline-offset-4">
                  {service.name}
                </span>
                <span aria-hidden="true" className="min-w-6 flex-1 -translate-y-1 border-b border-dotted border-border-strong" />
                {price ? <span className="mood-figure shrink-0 text-lg text-ink">{copy("service.price", { price })}</span> : null}
              </span>
              <span className="text-[13px] text-ink-muted">{copy("service.durationMin", { durationMin: service.durationMin })}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** One day at a time: previous / next around the full date, set large. */
function DayStepper({ days, selectedDaysAhead, onSelect, label }: DayPickerProps) {
  const index = Math.max(0, days.findIndex((day) => day.daysAhead === selectedDaysAhead));
  const current = days[index];
  const prev = index > 0 ? days[index - 1] : null;
  const next = index < days.length - 1 ? days[index + 1] : null;
  const stepButton = cn(
    "flex size-11 items-center justify-center rounded-full border border-border-strong text-lg text-ink transition-colors hover:border-ink disabled:opacity-30 disabled:hover:border-border-strong",
    FOCUS_OUTLINE,
  );
  return (
    <div role="group" aria-label={label} className="flex items-center justify-between gap-3">
      <p aria-live="polite" className="mood-heading min-w-0 text-2xl leading-tight text-ink">
        {current ? capitalizeFirst(label) : null}
        {current?.closed ? <span className="ml-2 align-middle text-[13px] font-normal text-ink-muted normal-case">{copy("day.closed")}</span> : null}
      </p>
      <div className="flex shrink-0 gap-2">
        <button type="button" className={stepButton} disabled={!prev} aria-label={copy("day.prev")} onClick={() => prev && onSelect(prev.daysAhead)}>
          <span aria-hidden="true">‹</span>
        </button>
        <button type="button" className={stepButton} disabled={!next} aria-label={copy("day.next")} onClick={() => next && onSelect(next.daysAhead)}>
          <span aria-hidden="true">›</span>
        </button>
      </div>
    </div>
  );
}

function ResourceLinks({ resources, selectedId, onSelect }: ResourcePickerProps) {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1">
      {resources.map((resource) => {
        const selected = resource.id === selectedId;
        return (
          <button
            key={resource.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(resource.id)}
            className={cn(
              "min-h-11 border-b-2 text-[15px] transition-colors",
              FOCUS_OUTLINE,
              selected ? "border-brand-primary font-semibold text-ink" : "border-transparent text-ink-muted hover:text-ink",
            )}
          >
            {resource.name}
          </button>
        );
      })}
    </div>
  );
}

function SlotText({ slots, selected, onSelect, resourceNameForLabel }: SlotPickerProps) {
  const { morning, afternoon } = splitSlotsByPartOfDay(slots);
  const grouped = morning.length > 0 && afternoon.length > 0;
  const renderRow = (list: string[]) => (
    <div className="flex flex-wrap gap-x-5 gap-y-1">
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
              "mood-figure min-h-11 min-w-11 border-b-2 text-xl transition-colors",
              FOCUS_OUTLINE,
              isSelected ? "border-brand-primary text-ink" : "border-transparent text-ink hover:border-border-strong",
            )}
          >
            {slot}
          </button>
        );
      })}
    </div>
  );
  if (!grouped) {
    return renderRow(slots);
  }
  return (
    <div className="flex flex-col gap-5">
      <div role="group" aria-label={copy("step2.group.morning")}>
        <p aria-hidden="true" className="mb-1 text-[13px] text-ink-muted">
          {copy("step2.group.morning")}
        </p>
        {renderRow(morning)}
      </div>
      <div role="group" aria-label={copy("step2.group.afternoon")}>
        <p aria-hidden="true" className="mb-1 text-[13px] text-ink-muted">
          {copy("step2.group.afternoon")}
        </p>
        {renderRow(afternoon)}
      </div>
    </div>
  );
}

/**
 * The receipt as one sentence on steps 2-3. Nothing on step 1 (nothing chosen yet) nor on step 4, whose
 * signed `step4.body` already says the same thing in full.
 */
function SentenceSummary({ step, service, resource, slot, isToday, dayParts, onChangeService, onChangeTime }: BookingSummaryProps) {
  if (step === 1 || step === 4 || !service) {
    return null;
  }
  const when = slot
    ? isToday
      ? copy("ticket.time.value", { time: slot })
      : copy("ticket.time.value.futureDate", { time: slot, ...(dayParts ?? {}) })
    : null;
  const price = formatServicePrice(service.price);
  const sentence = !when
    ? copy("summary.choose", { serviceName: service.name })
    : resource
      ? copy("summary.request.resource", { serviceName: service.name, resourceName: resource.name, when })
      : copy("summary.request", { serviceName: service.name, when });
  const meta = price
    ? copy("summary.meta.price", { durationMin: service.durationMin, price })
    : copy("summary.meta", { durationMin: service.durationMin });
  const linkButton = cn("min-h-11 text-sm font-medium text-ink underline underline-offset-4", FOCUS_OUTLINE);

  return (
    <aside aria-label={copy("ticket.title")} className="border-t border-border pt-6">
      <p className="mood-heading text-xl leading-snug text-ink normal-case">{sentence}</p>
      <p className="mt-2 text-sm text-ink-muted">{meta}</p>
      {onChangeService || onChangeTime ? (
        <div className="mt-2 flex flex-wrap gap-x-5">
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
      ) : null}
    </aside>
  );
}

export const editorialPortal: PortalMoodComponents = {
  Header,
  Intro,
  ServiceList: ServiceIndex,
  DayPicker: DayStepper,
  ResourcePicker: ResourceLinks,
  SlotPicker: SlotText,
  Summary: SentenceSummary,
  summaryPlacement: "after",
  layout: { kind: "classic" },
};
