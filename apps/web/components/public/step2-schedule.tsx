import { useEffect, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/public/empty-state";
import { ErrorBanner } from "@/components/public/error-banner";
import { LoadError } from "@/components/public/load-error";
import { stepHeadingClassName } from "@/components/public/portal-header";
import { ResourceChip } from "@/components/public/resource-chip";
import { TimeSlotGrid, TimeSlotGridSkeleton } from "@/components/public/time-slot-grid";
import { diagnoseSlots } from "@/lib/business-hours";
import { getBookingErrorCopy } from "@/lib/booking-error-copy";
import { copy } from "@/lib/public-copy";
import { getDayLabelParts } from "@/lib/public-format";
import type { PublicResourceDto, PublicServiceDto, PublicTenantDto } from "@/types/public";

/**
 * Step 2 - schedule and resource (`10b` section 4, `10a` 3.3; Hito 12 M5). The portal only offers TODAY and
 * says so: "Elige tu horario de hoy" and "Hoy, {weekday} {day} de {month}" on the tenant's clock. An empty grid
 * is one of THREE different real causes with their own copy (closed today / the last hour already passed /
 * this service does not fit - only the last one offers "Cambiar servicio"), and a failure to load the
 * `Resource` list is a `LoadError` with retry, never "no options".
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
    () => diagnoseSlots(tenant.businessHours, service.durationMin, tenant.timezone),
    [tenant, service],
  );
  const dayParts = useMemo(() => getDayLabelParts(new Date(), tenant.timezone), [tenant.timezone]);

  const selectedResource = resources?.find((r) => r.id === selectedResourceId) ?? null;
  const resourcesReady = !loading && !loadFailed && resources !== null;
  const hasSlots = diagnosis.kind === "ok";
  const showResourceRow = resourcesReady && resources.length > 1 && hasSlots;

  let body;
  if (loadFailed) {
    body = <LoadError title={copy("step2.loadError.title", { tenantName: tenant.name })} retrying={loading} onRetry={onRetryResources} />;
  } else if (loading || resources === null) {
    body = <TimeSlotGridSkeleton />;
  } else if (resources.length === 0) {
    // A tenant with services but zero active resources has nothing to assign a Booking to (every submission needs a resourceId).
    body = <EmptyState title={copy("step2.noResources", { tenantName: tenant.name })} />;
  } else if (diagnosis.kind === "closed") {
    body = <EmptyState title={copy("step2.empty.closed.title", { tenantName: tenant.name })} body={copy("step2.empty.closed.body")} />;
  } else if (diagnosis.kind === "pastLast") {
    body = <EmptyState title={copy("step2.empty.pastLast.title")} body={copy("step2.empty.pastLast.body")} />;
  } else if (diagnosis.kind === "noFit") {
    body = (
      <EmptyState
        title={copy("step2.empty.noFit.title")}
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

      {hasSlots && dayParts ? (
        <p className="mt-4 text-sm font-semibold text-ink">
          {copy("step2.dayLabel", { weekday: dayParts.weekday, day: dayParts.day, month: dayParts.month })}
        </p>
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
