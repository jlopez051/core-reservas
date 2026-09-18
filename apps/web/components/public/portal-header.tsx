import { cn } from "@/lib/utils";
import type { PublicTenantDto } from "@/types/public";

/**
 * Persistent header for the 4-step public booking funnel — logo/name, the
 * trust bar, and the brand progress hairline (Hito 8, Fase 3, `08d` sections
 * 4-5). Always rendered by `app/(public)/[slug]/page.tsx` around whichever
 * step is active, so it never remounts/flickers between steps (same
 * composition rule as `08d` section 5, "Persistencia").
 *
 * Wireframe reference (`08d` section 5): logo in a fixed white 44x44 box
 * (same pattern as `components/dashboard/sidebar.tsx` lines 98-112) with
 * text fallback when there's no `logoUrl`; tenant name `line-clamp-2` with a
 * full `title=` attribute for stress-tested long names (root task's real
 * example: "Tratamiento Facial Completo Anti-Edad con Masaje Incluido").
 */
export function PortalHeader({
  tenant,
  step,
}: {
  tenant: PublicTenantDto;
  /** 1-4, or `null` to hide the progress hairline (empty-catalog / full-page
   * error states — `08d` section 4: "No se muestra... solo tiene sentido
   * cuando hay un embudo real en curso"). */
  step: 1 | 2 | 3 | 4 | null;
}) {
  return (
    <header className="mx-auto w-full max-w-[640px] px-4 pt-8 md:pt-12">
      <div className="flex items-center gap-3">
        {tenant.logoUrl ? (
          <div className="flex size-11 shrink-0 items-center justify-center rounded-md bg-white p-1">
            {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary per-tenant external URL, same pattern as components/dashboard/sidebar.tsx */}
            <img src={tenant.logoUrl} alt={tenant.name} className="h-full w-full object-contain" />
          </div>
        ) : null}
        <p className="line-clamp-2 text-base font-semibold text-ink" title={tenant.name}>
          {tenant.name}
        </p>
      </div>

      <p className="mt-3 text-[13px] text-ink-muted">Sin registro. Sin contraseña. Solo tu nombre y tu teléfono.</p>

      <div className="mt-4 border-t border-border" />

      {step !== null ? <ProgressHairline step={step} /> : null}

      {step === 1 ? (
        <div className="mt-6">
          <h1 className="text-[28px] leading-[1.15] font-bold tracking-[-0.01em] text-ink md:text-[36px]">
            Reserva en {tenant.name} con solo 2 datos: tu nombre y tu teléfono
          </h1>
          <p className="mt-3 text-base leading-normal text-ink-muted">
            Elige tu servicio y tu horario. Te confirmamos en cuanto lo revisemos.
          </p>
        </div>
      ) : null}
    </header>
  );
}

/**
 * The distinctive UI piece of this portal (`08d` section 4): a 3px
 * horizontal line that's simultaneously a progress indicator and a
 * persistent, subtle second surface of tenant branding. `role="progressbar"`
 * for accessibility even though it's visually minimal.
 */
function ProgressHairline({ step }: { step: 1 | 2 | 3 | 4 }) {
  return (
    <div
      role="progressbar"
      aria-valuenow={step}
      aria-valuemin={1}
      aria-valuemax={4}
      aria-label={`Paso ${step} de 4`}
      className="h-[3px] w-full overflow-hidden rounded-full bg-border"
    >
      <div
        className="h-full rounded-full bg-brand-primary transition-[width] duration-200 ease-out motion-reduce:transition-none"
        style={{ width: `${(step / 4) * 100}%` }}
      />
    </div>
  );
}

/** Small shared helper so step headings (H2) share the same focus-on-mount
 * behavior described in `08d` section 11 ("Gestión de foco entre pasos").
 * Exported here since every step component needs it and none of them is a
 * more natural home than the shared header module. */
export function stepHeadingClassName(extra?: string) {
  return cn("text-xl leading-[1.25] font-semibold text-ink outline-none", extra);
}
