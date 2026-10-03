"use client";

import { useMemo } from "react";
import { allMoodFontsClassName } from "@/app/fonts/mood-fonts";
import { NEUTRAL_SURFACE_HEX } from "@/lib/contrast";
import type { Mood } from "@/lib/mood";
import { PORTAL_PAGE_HEX } from "@/lib/public-theme";
import { buildThemedRootStyle, toColor } from "@/lib/tenant-theme";
import { cn } from "@/lib/utils";

/** Which surface a background field paints (Hito 21f). */
type BackgroundTarget = "dashboard" | "site";

const FIELD_COPY: Record<BackgroundTarget, { label: string; help: string; previewTitle: string }> = {
  dashboard: {
    label: "Fondo del panel",
    help: "El fondo de esta aplicación. Tarjetas, bordes y texto se ajustan solos para leerse bien.",
    previewTitle: "Reservas de hoy",
  },
  site: {
    label: "Fondo de la página web",
    help: "El fondo de tu página, la de reservas, la de privacidad y la de gestionar una reserva.",
    previewTitle: "Elige un servicio",
  },
};

/**
 * "Colores de fondo" card of `/settings` (Hito 21f, `docs/hitos/21f_fondos_y_moods.md`): one field per surface,
 * each a colour picker plus a hex box, "Usar el del estilo" to go back to the Mood's own background, and a live
 * sample painted with the REAL palette engine (`lib/tenant-theme.ts#buildThemedRootStyle`, the same call the
 * layouts make), inside a `data-mood` box so it shows the selected Mood too.
 *
 * Values are form strings: `""` = the Mood's background, otherwise a hex colour.
 */
export function BackgroundSection({
  dashboardBackground,
  siteBackground,
  onChange,
  mood,
  primaryColor,
  disabled,
  errors,
}: {
  dashboardBackground: string;
  siteBackground: string;
  onChange: (target: BackgroundTarget, value: string) => void;
  mood: Mood;
  primaryColor: string;
  disabled: boolean;
  errors: Partial<Record<BackgroundTarget, string>>;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="mb-1 text-sm font-medium text-ink">Colores de fondo</p>
      <p className="mb-4 text-xs text-ink-muted">
        Vacío significa el fondo del estilo elegido. Vale cualquier color: con un fondo oscuro el texto pasa a claro.
      </p>
      <div className="grid gap-6 sm:grid-cols-2">
        <BackgroundField
          target="dashboard"
          value={dashboardBackground}
          onChange={(value) => onChange("dashboard", value)}
          mood={mood}
          primaryColor={primaryColor}
          disabled={disabled}
          error={errors.dashboard}
        />
        <BackgroundField
          target="site"
          value={siteBackground}
          onChange={(value) => onChange("site", value)}
          mood={mood}
          primaryColor={primaryColor}
          disabled={disabled}
          error={errors.site}
        />
      </div>
    </div>
  );
}

function BackgroundField({
  target,
  value,
  onChange,
  mood,
  primaryColor,
  disabled,
  error,
}: {
  target: BackgroundTarget;
  value: string;
  onChange: (value: string) => void;
  mood: Mood;
  primaryColor: string;
  disabled: boolean;
  error: string | undefined;
}) {
  const { label, help, previewTitle } = FIELD_COPY[target];
  const inputId = `settings-background-${target}`;
  const color = toColor(value.trim());
  const brand = toColor(primaryColor) ?? "#111111";

  // Same call as `app/(dashboard)/layout.tsx` (dashboard) and `app/(public)/[slug]/layout.tsx` (site).
  const sampleStyle = useMemo(
    () =>
      target === "dashboard"
        ? buildThemedRootStyle(brand, color, NEUTRAL_SURFACE_HEX, "background").style
        : buildThemedRootStyle(brand, color, PORTAL_PAGE_HEX, "muted").style,
    [target, brand, color],
  );

  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className="text-sm font-medium text-ink">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`Selector de color: ${label.toLowerCase()}`}
          disabled={disabled}
          className="h-9 w-9 shrink-0 cursor-pointer rounded-md border border-input bg-background disabled:cursor-not-allowed"
          value={color && color.length === 7 ? color : "#ffffff"}
          onChange={(event) => onChange(event.target.value)}
        />
        <input
          id={inputId}
          type="text"
          placeholder="Del estilo"
          disabled={disabled}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${inputId}-help`}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        />
      </div>
      {value.trim().length > 0 && !disabled ? (
        <button
          type="button"
          onClick={() => onChange("")}
          className="text-xs font-medium text-ink underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Usar el del estilo
        </button>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-status-cancelled">
          {error}
        </p>
      ) : null}
      <p id={`${inputId}-help`} className="text-xs text-ink-muted">
        {help}
      </p>

      {/* Live sample: the real Mood tokens (`data-mood`) with the derived palette inline on top. */}
      <div
        aria-hidden="true"
        data-mood={mood}
        style={sampleStyle}
        className={cn(allMoodFontsClassName, "rounded-lg border border-border p-3", target === "site" ? "bg-muted" : "bg-background")}
      >
        <div className="rounded-[var(--radius)] border border-border bg-card p-3">
          <p className="mood-heading text-sm text-ink">{previewTitle}</p>
          <p className="mt-0.5 text-xs text-ink-muted">Texto secundario de ejemplo</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="rounded-[var(--radius)] bg-brand-primary px-2.5 py-1 text-xs font-medium text-brand-on-primary">
              Botón
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs text-ink">
              <span className="size-2 rounded-full bg-status-pending" />
              Pendiente
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
