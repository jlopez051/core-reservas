import { useEffect, useRef } from "react";
import { EmptyState } from "@/components/public/empty-state";
import { LoadError } from "@/components/public/load-error";
import { ServiceCard, ServiceCardSkeleton } from "@/components/public/service-card";
import { stepHeadingClassName } from "@/components/public/portal-header";
import { copy } from "@/lib/public-copy";
import type { Step1View } from "@/lib/public-funnel";
import type { PublicServiceDto, PublicTenantDto } from "@/types/public";

/**
 * Step 1 - service selection (`10b` section 4, `10a` 3.3; Hito 12 M5). What is shown depends on {@link Step1View},
 * decided by `lib/public-funnel.ts#getStep1View` so each dead end has its OWN cause and copy:
 * the list (or its skeleton), a load failure with retry, an empty catalog, or - before spending a tap - that
 * today has no hours left ("cerrado" / "ya no quedan horarios"; `10b` S5).
 */
export function Step1Service({
  tenant,
  view,
  services,
  retrying,
  onRetry,
  onSelect,
}: {
  tenant: PublicTenantDto;
  view: Step1View;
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
    case "closed":
      return (
        <section className="mt-4">
          <EmptyState
            title={copy("step1.closedNow.closed.title", { tenantName: tenant.name })}
            body={copy("step1.closedNow.closed.body")}
          />
        </section>
      );
    case "pastLast":
      return (
        <section className="mt-4">
          <EmptyState title={copy("step1.closedNow.pastLast.title")} body={copy("step1.closedNow.pastLast.body")} />
        </section>
      );
    default:
      return (
        <section>
          <h2 ref={headingRef} tabIndex={-1} className={stepHeadingClassName()}>
            {copy("step1.listLabel")}
          </h2>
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
