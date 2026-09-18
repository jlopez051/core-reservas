import { useEffect, useMemo, useRef } from "react";
import { ResourceChip } from "@/components/public/resource-chip";
import { TimeSlotGrid, TimeSlotGridSkeleton } from "@/components/public/time-slot-grid";
import { ErrorBanner } from "@/components/public/error-banner";
import { stepHeadingClassName } from "@/components/public/portal-header";
import { generateTimeSlots } from "@/lib/business-hours";
import { getBookingErrorCopy } from "@/lib/booking-error-copy";
import type { PublicResourceDto, PublicServiceDto, PublicTenantDto } from "@/types/public";

/** Paso 2 — Selección de horario y recurso (`08c`/`08d` section 7). */
export function Step2Schedule({
  tenant,
  service,
  resources,
  loading,
  selectedResourceId,
  onSelectResource,
  selectedSlot,
  onSelectSlot,
  conflictError,
  onDismissConflict,
}: {
  tenant: PublicTenantDto;
  service: PublicServiceDto;
  resources: PublicResourceDto[] | null;
  loading: boolean;
  selectedResourceId: string | null;
  onSelectResource: (id: string) => void;
  selectedSlot: string | null;
  onSelectSlot: (slot: string) => void;
  /** Set when the previous submit attempt from this same step came back
   * `409 CONFLICT` — `08d` section 10.3: the user is returned here with the
   * banner shown inline. */
  conflictError: boolean;
  onDismissConflict: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const slots = useMemo(() => generateTimeSlots(tenant.businessHours, service.durationMin, tenant.timezone), [tenant, service]);

  const selectedResource = resources?.find((r) => r.id === selectedResourceId) ?? null;
  const showResourceRow = !loading && resources !== null && resources.length > 1;

  return (
    <section className="mt-8">
      <h2 ref={headingRef} tabIndex={-1} className={stepHeadingClassName()}>
        Elige el horario que prefieras
      </h2>
      <p className="mt-1 text-base text-ink-muted">Comprobaremos que siga libre en el momento de enviar tu solicitud.</p>

      {conflictError ? (
        <ErrorBanner copy={getBookingErrorCopy("CONFLICT")} onAction={onDismissConflict} onDismiss={onDismissConflict} />
      ) : null}

      {showResourceRow ? (
        <div className="mt-6">
          <p className="text-[13px] font-medium tracking-wide text-ink-muted uppercase">Disponibilidad</p>
          <div className="mt-2 flex snap-x gap-2 overflow-x-auto pb-1">
            {resources!.map((resource) => (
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

      <div className="mt-6">
        {loading || resources === null ? (
          <TimeSlotGridSkeleton />
        ) : resources.length === 0 ? (
          // Defensive edge case (not explicitly covered by 08c/08d): a
          // tenant with services but zero active resources has nothing to
          // assign a Booking to — every submission needs a resourceId. Same
          // calm, non-alarming treatment as the other legitimate empty
          // states (08d section 6.3 / the grid-vacío copy above).
          <div className="rounded-lg border border-border bg-surface p-6 text-center">
            <p className="text-sm text-ink-muted">
              {tenant.name} no tiene recursos disponibles para reservar por ahora.
            </p>
          </div>
        ) : (
          <TimeSlotGrid
            slots={slots}
            selected={selectedSlot}
            onSelect={onSelectSlot}
            resourceNameForLabel={resources.length > 1 ? (selectedResource?.name ?? null) : null}
          />
        )}
      </div>

      {resources && resources.length > 0 && slots.length > 0 ? (
        <div className="mt-4 flex items-start gap-2 border-t border-border pt-3">
          <span aria-hidden="true" className="mt-0.5 text-ink-muted">
            ⓘ
          </span>
          <p className="text-[13px] text-ink-muted">
            Estos horarios están libres según el horario del negocio. Si tarda en enviar tu solicitud, alguien podría
            adelantarse — puedes elegir otro al momento.
          </p>
        </div>
      ) : null}
    </section>
  );
}
