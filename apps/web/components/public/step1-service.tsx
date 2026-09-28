import { useEffect, useRef } from "react";
import { EmptyState } from "@/components/public/empty-state";
import { LoadError } from "@/components/public/load-error";
import { ServiceCard, ServiceCardSkeleton } from "@/components/public/service-card";
import { stepHeadingClassName } from "@/components/public/portal-header";
import { copy } from "@/lib/public-copy";
import type { TodayStatus } from "@/lib/business-hours";
import type { Step1View } from "@/lib/public-funnel";
import type { PublicServiceDto, PublicTenantDto } from "@/types/public";

/**
 * Step 1 - service selection (`10b` section 4, `10a` 3.3; Hito 12 M5; `todayStatus` notice added Hito 13
 * M6). What is shown depends on {@link Step1View}, decided by `lib/public-funnel.ts#getStep1View` so each
 * dead end has its OWN cause and copy: the list (or its skeleton), a load failure with retry, or an empty
 * catalog.
 *
 * `todayStatus` (`10b` S5's original early-warning signal, `lib/business-hours.ts#getTodayStatus`) is no
 * longer a BLOCKING view (Hito 13 M6: once a day selector exists in step 2, "today has no hours" is not a
 * dead end - the customer can still pick a service and then a different day). When it is not `"open"`, a
 * small non-blocking notice appears ABOVE the still-fully-usable service list, reusing the already-signed
 * `step1.closedNow.*` strings (title unchanged; body updated by M6, see `lib/public-copy.ts`, to stop
 * telling the customer to "come back later" now that they do not have to).
 */
export function Step1Service({
  tenant,
  view,
  todayStatus,
  services,
  retrying,
  onRetry,
  onSelect,
}: {
  tenant: PublicTenantDto;
  view: Step1View;
  todayStatus: TodayStatus;
  services: PublicServiceDto[] | null;
  retrying: boolean;
  onRetry: () => void;
  onSelect: (service: PublicServiceDto) => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  switch (view) {
    case "loadError":
      return (
        <section className="mt-4">
          <LoadError title={copy("step1.loadError.title", { tenantName: tenant.name })} retrying={retrying} onRetry={onRetry} />
        </section>
      );
    case "emptyCatalog":
      return (
        <section className="mt-4">
          <EmptyState
            title={copy("step1.emptyCatalog.title", { tenantName: tenant.name })}
            body={copy("step1.emptyCatalog.body")}
          />
        </section>
      );
    default:
      return (
        <section>
          <h2 ref={headingRef} tabIndex={-1} className={stepHeadingClassName()}>
            {copy("step1.listLabel")}
          </h2>
          {todayStatus !== "open" ? (
            <div className="mt-2 flex items-start gap-2 rounded-sm border border-border-strong bg-surface px-3 py-2.5">
              <span aria-hidden="true" className="mt-0.5 text-ink-muted">
                ⓘ
              </span>
              <p className="text-[13px] text-ink-muted">
                {todayStatus === "closed"
                  ? `${copy("step1.closedNow.closed.title", { tenantName: tenant.name })} ${copy("step1.closedNow.closed.body")}`
                  : `${copy("step1.closedNow.pastLast.title")} ${copy("step1.closedNow.pastLast.body")}`}
              </p>
            </div>
          ) : null}
          <p className="mt-1 text-[13px] text-ink-muted">{copy("step1.payNote")}</p>

          <div className="mt-4 flex flex-col gap-2">
            {view === "loading" || services === null
              ? Array.from({ length: 3 }, (_, i) => <ServiceCardSkeleton key={i} />)
              : services.map((service) => <ServiceCard key={service.id} service={service} onSelect={() => onSelect(service)} />)}
          </div>
        </section>
      );
  }
}
