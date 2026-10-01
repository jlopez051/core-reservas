"use client";

import { cn } from "@/lib/utils";
import { PortalHeader, PortalIntro } from "@/components/public/portal-header";
import { ResourceChip } from "@/components/public/resource-chip";
import { ServiceCard, ServiceCardSkeleton } from "@/components/public/service-card";
import { FOCUS_OUTLINE, HOVER_TINT } from "@/components/public/styles";
import { TicketSummary } from "@/components/public/ticket-summary";
import { TimeSlotGrid } from "@/components/public/time-slot-grid";
import { copy } from "@/lib/public-copy";
import { capitalizeFirst } from "@/lib/public-format";
import type { DayPickerProps, PortalMoodComponents, ResourcePickerProps, ServiceListProps } from "@/types/mood-components";

/**
 * Contemporáneo ("herramienta", Hito 20a): the Hito 12 M5 "Recibo" direction, kept as is - it is already
 * the precise, column-aligned tool this Mood describes, and every piece of it carries signed copy and
 * verified accessibility. The only new piece is the horizontal day strip that replaces the native date input.
 */
function ServiceList({ services, onSelect }: ServiceListProps) {
  return (
    <div className="flex flex-col gap-2">
      {services === null
        ? Array.from({ length: 3 }, (_, i) => <ServiceCardSkeleton key={i} />)
        : services.map((service) => <ServiceCard key={service.id} service={service} onSelect={() => onSelect(service)} />)}
    </div>
  );
}

/** Horizontally scrolling strip of day chips (scroll-snap); closed days stay selectable but read as closed. */
function DayStrip({ days, selectedDaysAhead, onSelect, label }: DayPickerProps) {
  return (
    <div>
      {/* p-1/-m-1: the scroll container would otherwise clip the chips' 2px + 2px-offset focus outline. */}
      <div role="group" aria-label={label} className="-mx-1 flex snap-x gap-2 overflow-x-auto p-1">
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
                "flex min-h-14 w-14 shrink-0 snap-start flex-col items-center justify-center rounded-sm border text-[12px] leading-tight transition-colors",
                FOCUS_OUTLINE,
                selected
                  ? "border-transparent bg-brand-primary text-brand-on-primary"
                  : cn("border-border-strong bg-surface text-ink-muted", HOVER_TINT),
              )}
            >
              <span>{day.isToday ? copy("day.today") : day.weekdayShort}</span>
              <span className={cn("text-base font-semibold tabular-nums", selected ? "text-brand-on-primary" : "text-ink", day.closed && !selected && "line-through")}>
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

function ResourceRow({ resources, selectedId, onSelect }: ResourcePickerProps) {
  return (
    <div className="-mx-1 flex snap-x gap-2 overflow-x-auto p-1">
      {resources.map((resource) => (
        <ResourceChip key={resource.id} resource={resource} selected={resource.id === selectedId} onSelect={() => onSelect(resource.id)} />
      ))}
    </div>
  );
}

export const contemporaneoPortal: PortalMoodComponents = {
  Header: PortalHeader,
  Intro: PortalIntro,
  ServiceList,
  DayPicker: DayStrip,
  ResourcePicker: ResourceRow,
  SlotPicker: TimeSlotGrid,
  Summary: TicketSummary,
  summaryPlacement: "aside",
};
