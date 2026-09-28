import { useEffect, useMemo, useRef } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/public/empty-state";
import { ErrorBanner } from "@/components/public/error-banner";
import { FOCUS_OUTLINE } from "@/components/public/styles";
import { LoadError } from "@/components/public/load-error";
import { stepHeadingClassName } from "@/components/public/portal-header";
import { ResourceChip } from "@/components/public/resource-chip";
import { TimeSlotGrid, TimeSlotGridSkeleton } from "@/components/public/time-slot-grid";
import { diagnoseSlots, dayNumberToCalendarDate, formatCalendarDate } from "@/lib/business-hours";
import { getBookingErrorCopy } from "@/lib/booking-error-copy";
import { copy } from "@/lib/public-copy";
import { getDayLabelParts } from "@/lib/public-format";
import { dayLooksDifferentOnDevice, getSelectableDateRange, parseSelectedDateToDaysAhead } from "@/lib/public-advance";
import type { PublicResourceDto, PublicServiceDto, PublicTenantDto } from "@/types/public";

/**
 * Step 2 - schedule and resource (`10b` section 4, `10a` 3.3; Hito 12 M5; day selector added Hito 13 M6,
 * `docs/hitos/13c_m6_future_dates.md`). The heading now says "Elige el día y el horario" (`10b`'s own
 * "con selector" variant): a native `<input type="date">` picks the TARGET day, `min` = today and `max` =
 * the last day the server actually accepts (see `lib/public-advance.ts` — mirrors
 * `apps/api/src/validation/booking-advance.rules.ts` exactly, so a day the server would reject with `400
 * BOOKING_TOO_FAR_AHEAD` can never be selected here). Changing the day clears any selected slot (a slot
 * belongs to a specific day) via `onSelectDate`, same pattern as `onChangeService` for a different
 * service. An empty grid is one of THREE different real causes with their own copy (closed that day / the
 * last hour already passed - today only / this service does not fit - only the last one offers "Cambiar
 * servicio"), and a failure to load the `Resource` list is a `LoadError` with retry, never "no options".
 */
export function Step2Schedule({
  tenant,
  service,
  resources,
  loading,
  loadFailed,
  onRetryResources,
  selectedResourceId,
  onSelectResource,
  selectedDaysAhead,
  onSelectDate,
  selectedSlot,
  onSelectSlot,
  conflictError,
  onDismissConflict,
  onChangeService,
}: {
  tenant: PublicTenantDto;
  service: PublicServiceDto;
  resources: PublicResourceDto[] | null;
  loading: boolean;
  /** The last `Resource` list request failed. */
  loadFailed: boolean;
  onRetryResources: () => void;
  selectedResourceId: string | null;
  onSelectResource: (id: string) => void;
  /** Hito 13 M6. Whole TENANT-calendar days from today; `0` = today. */
  selectedDaysAhead: number;
  /** Hito 13 M6. Clears the selected slot too (a slot only means something for the day it was picked on) - same pattern as `onChangeService`. */
  onSelectDate: (daysAhead: number) => void;
  selectedSlot: string | null;
  onSelectSlot: (slot: string) => void;
  /** Set when the previous submit attempt from this same step came back `409 CONFLICT` - `08d` section 10.3: the user is returned here with the banner shown inline. */
  conflictError: boolean;
  onDismissConflict: () => void;
  /** Back to step 1 keeping every entered value (the service line of the receipt does the same; this is the way out of the "no fit" dead end). */
  onChangeService: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const diagnosis = useMemo(
    () => diagnoseSlots(tenant.businessHours, service.durationMin, tenant.timezone, new Date(), selectedDaysAhead),
    [tenant, service, selectedDaysAhead],
  );
  const dayParts = useMemo(
    () => getDayLabelParts(new Date(), tenant.timezone, selectedDaysAhead),
    [tenant.timezone, selectedDaysAhead],
  );
  // `range` is `null` only for an invalid `tenant.timezone` (the grid is empty in that case anyway, see
  // `diagnoseSlots`'s own "closed" fallback), so the picker is simply omitted then.
  const range = useMemo(() => getSelectableDateRange(tenant.timezone), [tenant.timezone]);
  const selectedDateValue = useMemo(
    () => (range ? formatCalendarDate(dayNumberToCalendarDate(range.todayDayNumber + selectedDaysAhead)) : ""),
    [range, selectedDaysAhead],
  );
  // H5 (`09h` §6): the day about to be booked may silently differ from "today" on the customer's OWN
  // device (near midnight, different zone) - computed once per render, not on a live tick (same
  // simplicity `dayParts` above already accepts: this component only ever mounts client-side, after a
  // step transition, never during the funnel's initial SSR/hydration - see `lib/public-advance.ts`'s doc
  // comment on `dayLooksDifferentOnDevice`).
  const showTimezoneNote = dayLooksDifferentOnDevice(tenant.timezone, selectedDaysAhead);

  function handleDateChange(value: string) {
    if (!range) {
      return;
    }
    const daysAhead = parseSelectedDateToDaysAhead(value, range.todayDayNumber);
    const maxDaysAhead = parseSelectedDateToDaysAhead(range.max, range.todayDayNumber);
    // Belt-and-braces: `min`/`max` stop the native picker UI, but a hand-typed value can still slip
    // through as an `onChange` with an out-of-range date in some browsers - never forward one (the point
    // of `10b`/`13c`'s "ni un día más ni uno menos" requirement is that this component itself is the
    // guard, not just the picker's own `min`/`max` attributes).
    if (daysAhead === null || maxDaysAhead === null || daysAhead < 0 || daysAhead > maxDaysAhead) {
      return;
    }
    onSelectDate(daysAhead);
  }

  const selectedResource = resources?.find((r) => r.id === selectedResourceId) ?? null;
  const resourcesReady = !loading && !loadFailed && resources !== null;
  const hasSlots = diagnosis.kind === "ok";
  const showResourceRow = resourcesReady && resources.length > 1 && hasSlots;
  const isToday = selectedDaysAhead === 0;

  let body;
  if (loadFailed) {
    body = <LoadError title={copy("step2.loadError.title", { tenantName: tenant.name })} retrying={loading} onRetry={onRetryResources} />;
  } else if (loading || resources === null) {
    body = <TimeSlotGridSkeleton />;
  } else if (resources.length === 0) {
    // A tenant with services but zero active resources has nothing to assign a Booking to (every submission needs a resourceId).
    body = <EmptyState title={copy("step2.noResources", { tenantName: tenant.name })} />;
  } else if (diagnosis.kind === "closed") {
    body = (
      <EmptyState
        title={
          isToday
            ? copy("step2.empty.closed.title", { tenantName: tenant.name })
            : copy("step2.empty.closed.future.title", { tenantName: tenant.name, ...(dayParts ?? {}) })
        }
        body={copy("step2.empty.closed.body")}
      />
    );
  } else if (diagnosis.kind === "pastLast") {
    // Only possible for `selectedDaysAhead === 0` (a future day can never be "the last hour already
    // passed" - see `lib/business-hours.ts#getTodayStatus`), so no day-aware variant is needed here.
    body = <EmptyState title={copy("step2.empty.pastLast.title")} body={copy("step2.empty.pastLast.body")} />;
  } else if (diagnosis.kind === "noFit") {
    body = (
      <EmptyState
        title={
          isToday
            ? copy("step2.empty.noFit.title")
            : copy("step2.empty.noFit.future.title", { ...(dayParts ?? {}) })
        }
        body={copy("step2.empty.noFit.body")}
        action={
          <Button type="button" variant="outline" onClick={onChangeService} className="h-11 min-h-11 px-4">
            {copy("step2.back")}
          </Button>
        }
      />
    );
  } else {
    body = (
      <TimeSlotGrid
        slots={diagnosis.slots}
        selected={selectedSlot}
        onSelect={onSelectSlot}
        resourceNameForLabel={resources.length > 1 ? (selectedResource?.name ?? null) : null}
      />
    );
  }

  return (
    <section>
      <h2 ref={headingRef} tabIndex={-1} className={stepHeadingClassName()}>
        {copy("step2.h2")}
      </h2>
      {hasSlots ? <p className="mt-1 text-sm text-ink-muted">{copy("step2.subtitle")}</p> : null}

      {conflictError ? (
        <ErrorBanner copy={getBookingErrorCopy("CONFLICT")} onAction={onDismissConflict} onDismiss={onDismissConflict} />
      ) : null}

      {range ? (
        <div className="mt-4">
          <label htmlFor="portal-day" className="text-[13px] text-ink-muted">
            {dayParts ? (isToday ? copy("step2.dayLabel", { ...dayParts }) : copy("step2.dayLabel.future", { ...dayParts })) : null}
          </label>
          <input
            id="portal-day"
            type="date"
            min={range.min}
            max={range.max}
            value={selectedDateValue}
            onChange={(e) => handleDateChange(e.target.value)}
            className={cn(
              "mt-1 block h-11 rounded-sm border border-border-strong bg-surface px-3 text-sm text-ink",
              FOCUS_OUTLINE,
            )}
          />
          {showTimezoneNote ? (
            <p className="mt-1.5 text-[13px] text-ink-muted">{copy("step2.timezoneNote", { tenantName: tenant.name, timezone: tenant.timezone })}</p>
          ) : null}
        </div>
      ) : null}

      {showResourceRow ? (
        <div className="mt-4">
          <p className="text-[13px] text-ink-muted">{copy("step2.resourceLabel")}</p>
          {/* p-1/-m-1: the scroll container would otherwise clip the 2px + 2px-offset focus outline of the chips */}
          <div className="mt-2 -mx-1 flex snap-x gap-2 overflow-x-auto p-1">
            {resources.map((resource) => (
              <ResourceChip
                key={resource.id}
                resource={resource}
                selected={resource.id === selectedResourceId}
                onSelect={() => onSelectResource(resource.id)}
              />
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-4">{body}</div>

      {resourcesReady && resources.length > 0 && hasSlots ? (
        <div className="mt-4 flex items-start gap-2 border-t border-border pt-3">
          <span aria-hidden="true" className="mt-0.5 text-ink-muted">
            ⓘ
          </span>
          <p className="text-[13px] text-ink-muted">{copy("step2.honestyNote")}</p>
        </div>
      ) : null}
    </section>
  );
}
