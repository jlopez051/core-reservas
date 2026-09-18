import { useEffect, useRef } from "react";
import { ServiceCard, ServiceCardSkeleton } from "@/components/public/service-card";
import { stepHeadingClassName } from "@/components/public/portal-header";
import type { PublicServiceDto, PublicTenantDto } from "@/types/public";

/** Paso 1 — Selección de servicio (`08c`/`08d` section 6). */
export function Step1Service({
  tenant,
  services,
  loading,
  onSelect,
}: {
  tenant: PublicTenantDto;
  services: PublicServiceDto[] | null;
  loading: boolean;
  onSelect: (service: PublicServiceDto) => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  if (!loading && services !== null && services.length === 0) {
    return (
      <section className="mt-8">
        <p className="text-center text-base text-ink">
          {tenant.name} todavía no tiene servicios disponibles para reservar online.
          <br />
          <span className="text-ink-muted">Vuelve a intentarlo más tarde.</span>
        </p>
      </section>
    );
  }

  return (
    <section className="mt-8">
      <h2 ref={headingRef} tabIndex={-1} className={stepHeadingClassName()}>
        ¿Qué quieres reservar?
      </h2>
      <p className="mt-1 text-base text-ink-muted">Elige un servicio para ver los horarios disponibles.</p>

      <div className="mt-6 flex flex-col gap-3">
        {loading || services === null
          ? Array.from({ length: 3 }, (_, i) => <ServiceCardSkeleton key={i} />)
          : services.map((service) => (
              <ServiceCard key={service.id} service={service} onSelect={() => onSelect(service)} />
            ))}
      </div>
    </section>
  );
}
