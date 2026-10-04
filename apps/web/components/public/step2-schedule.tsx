import { useEffect, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/public/empty-state";
import { ErrorBanner } from "@/components/public/error-banner";
import { LoadError } from "@/components/public/load-error";
import { stepHeadingClassName } from "@/components/public/portal-header";
import { getPortalMood } from "@/components/public/moods/registry";
import { TimeSlotGridSkeleton } from "@/components/public/time-slot-grid";
import { diagnoseSlots, targetDateString, type SlotDiagnosis } from "@/lib/business-hours";
import { isClosureDay } from "@/lib/closures";
import { removeBusySlots, withoutOwnBooking } from "@/lib/slot-availability";
import { isValidTimeZone } from "@/lib/zoned-time";
import { useResourceAvailability } from "@/hooks/use-resource-availability";
import { bookableHours } from "@/lib/public-resources";
import { getBookingErrorCopy } from "@/lib/booking-error-copy";
import { copy } from "@/lib/public-copy";
import { getDayLabelParts } from "@/lib/public-format";
import { dayLooksDifferentOnDevice } from "@/lib/public-advance";
import { getDayOptions } from "@/lib/portal-days";
import type { BusyInterval } from "@core-reservas/types";
import type { PublicResourceDto, PublicServiceDto, PublicTenantDto } from "@/types/public";

/**
 * Step 2 - schedule and resource (`10b` section 4, `10a` 3.3; Hito 12 M5; day selector added Hito 13 M6,
 * `docs/hitos/13c_m6_future_dates.md`). The heading now says "Elige el día y el horario" (`10b`'s own
 * "con selector" variant): since Hito 20a the Mood's `DayPicker` (strip / stepper / folder tabs, see
 * `components/public/moods/`) picks the TARGET day from `lib/portal-days.ts#getDayOptions` - today up to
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
  ownBooking,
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
  /** Back to step 1 keeping every entered value (the service line of the receipt does the same; this is the way out of the "no fit" dead end). Omitted (Hito 26d, changing the time of a booking): no button. */
  onChangeService?: () => void;
  /** Hito 26d: the booking being moved; its own slot is not shown as taken. */
  ownBooking?: BusyInterval;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const selectedResource = resources?.find((r) => r.id === selectedResourceId) ?? null;
  // Hito 21c: the grid and the day picker follow the chosen resource's own hours (the API sends them already
  // intersected with the business hours); a resource without own hours uses the business hours as before.
  const hours = bookableHours(tenant.businessHours, selectedResource);
  // Hito 25a: a day inside one of the business's closures reads as a closed day (same empty state).
  const diagnosis = useMemo<SlotDiagnosis>(
    () =>
      isClosureDay(tenant.closures, tenant.timezone, new Date(), selectedDaysAhead)
        ? { kind: "closed" }
        : diagnoseSlots(hours, service.durationMin, tenant.timezone, new Date(), selectedDaysAhead),
    [hours, service, tenant.closures, tenant.timezone, selectedDaysAhead],
  );
  // Hito 22a (B6): what is already taken for this resource on this day. While it loads the grid shows its
  // skeleton; if it fails the grid falls back to the bookable hours (the API still answers 409 for a taken slot).
  const targetDate = useMemo(
    () => (isValidTimeZone(tenant.timezone) ? targetDateString(new Date(), tenant.timezone, selectedDaysAhead) : null),
    [tenant.timezone, selectedDaysAhead],
  );
  // A closed day needs no availability request.
  const availability = useResourceAvailability(tenant.slug, selectedResource?.id ?? null, diagnosis.kind === "closed" ? null : targetDate);
  const freeSlots = useMemo(() => {
    if (diagnosis.kind !== "ok") {
      return [];
    }
    if (availability.status !== "ready") {
      return diagnosis.slots;
    }
    const busy = ownBooking ? withoutOwnBooking(availability.busy, ownBooking) : availability.busy;
    return removeBusySlots(diagnosis.slots, busy, service.durationMin, tenant.timezone, new Date(), selectedDaysAhead);
  }, [diagnosis, availability, service.durationMin, tenant.timezone, selectedDaysAhead, ownBooking]);
  const dayParts = useMemo(
    () => getDayLabelParts(new Date(), tenant.timezone, selectedDaysAhead),
    [tenant.timezone, selectedDaysAhead],
  );
  // Hito 20a: the explicit list of selectable days (same `0..MAX_ADVANCE_DAYS` window the native
  // `<input type="date">` of M6 had as `min`/`max`), laid out by the Mood's `DayPicker`. `null` only for an
  // invalid `tenant.timezone` (the grid is empty then anyway), so the picker is simply omitted.
  const days = useMemo(
    () => getDayOptions(hours, tenant.timezone, new Date(), undefined, tenant.closures),
    [hours, tenant.timezone, tenant.closures],
  );
  // H5 (`09h` §6): the day about to be booked may silently differ from "today" on the customer's OWN
  // device (near midnight, different zone) - computed once per render, not on a live tick (same
  // simplicity `dayParts` above already accepts: this component only ever mounts client-side, after a
  // step transition, never during the funnel's initial SSR/hydration - see `lib/public-advance.ts`'s doc
  // comment on `dayLooksDifferentOnDevice`).
  const showTimezoneNote = dayLooksDifferentOnDevice(tenant.timezone, selectedDaysAhead);

  function handleSelectDay(daysAhead: number) {
    // The picker only ever offers days inside the window, but keep this component the guard (`13c`'s
    // "ni un día más ni uno menos"), exactly like the M6 `handleDateChange` it replaces.
    if (days && days.some((day) => day.daysAhead === daysAhead)) {
      onSelectDate(daysAhead);
    }
  }

  const { DayPicker, ResourcePicker, SlotPicker } = getPortalMood(tenant.mood);
  const resourcesReady = !loading && !loadFailed && resources !== null;
  const hasSlots = diagnosis.kind === "ok" && freeSlots.length > 0;
  // The resource row depends on the bookable hours, not on free slots: a full resource must still let the
  // customer switch to another one.
  const showResourceRow = resourcesReady && resources.length > 1 && diagnosis.kind === "ok";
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
          onChangeService ? (
            <Button type="button" variant="outline" onClick={onChangeService} className="h-11 min-h-11 px-4">
              {copy("step2.back")}
            </Button>
          ) : undefined
        }
      />
    );
  } else if (availability.status === "loading") {
    body = <TimeSlotGridSkeleton />;
  } else if (freeSlots.length === 0) {
    body = <EmptyState title={copy("step2.empty.full.title")} body={copy("step2.empty.full.body")} />;
  } else {
    body = (
      <SlotPicker
        slots={freeSlots}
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

      {days ? (
        <div className="mt-4">
          <DayPicker
            days={days}
            selectedDaysAhead={selectedDaysAhead}
            onSelect={handleSelectDay}
            label={dayParts ? (isToday ? copy("step2.dayLabel", { ...dayParts }) : copy("step2.dayLabel.future", { ...dayParts })) : copy("step2.h2")}
          />
          {showTimezoneNote ? (
            <p className="mt-1.5 text-[13px] text-ink-muted">{copy("step2.timezoneNote", { tenantName: tenant.name, timezone: tenant.timezone })}</p>
          ) : null}
        </div>
      ) : null}

      {showResourceRow ? (
        <div className="mt-4">
          <p className="text-[13px] text-ink-muted">{copy("step2.resourceLabel")}</p>
          <div className="mt-2">
            <ResourcePicker resources={resources} selectedId={selectedResourceId} onSelect={onSelectResource} />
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
