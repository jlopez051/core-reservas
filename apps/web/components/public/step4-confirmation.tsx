import { useEffect, useRef } from "react";
import { PendingStatusBadge } from "@/components/public/status-badge";
import type { PublicResourceDto, PublicServiceDto, PublicTenantDto } from "@/types/public";

/**
 * Paso 4 — Confirmación de envío (`08c`/`08d` section 9). Deliberately NO
 * primary action button — Marketing's approved copy has none, and Diseño's
 * rule is explicit: "Diseño no añade un CTA que Marketing no escribió".
 */
export function Step4Confirmation({
  tenant,
  service,
  resource,
  slot,
  phoneNumber,
}: {
  tenant: PublicTenantDto;
  service: PublicServiceDto;
  resource: PublicResourceDto | null;
  slot: string;
  phoneNumber: string;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section className="mt-8 text-center">
      <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-bold text-ink outline-none">
        ¡Solicitud enviada!
      </h2>

      <div className="mt-4 flex justify-center">
        <PendingStatusBadge />
      </div>

      <p className="mt-6 text-base text-ink">
        {tenant.name} ha recibido tu solicitud para {service.name}
        {resource ? ` · ${resource.name}` : ""} a las {slot}.
      </p>

      <p className="mt-4 text-base text-ink">
        Un responsable del negocio la revisará y se pondrá en contacto contigo al{" "}
        <span className="tabular-nums">{phoneNumber}</span> en cuanto quede confirmada.
      </p>

      <p className="mt-4 text-sm text-ink-muted">No hace falta que hagas nada más por ahora.</p>
    </section>
  );
}
