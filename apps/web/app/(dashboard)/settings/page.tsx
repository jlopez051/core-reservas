"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks/use-can";
import { useZodForm } from "@/hooks/use-zod-form";
import { apiGet, apiPatch, isApiRequestError } from "@/lib/api-client";
import { getAccessibleBrandColors, NEUTRAL_SURFACE_HEX } from "@/lib/contrast";
import { cn } from "@/lib/utils";
import { MOOD_LABELS, MOOD_VALUES, parseMood, type Mood } from "@/lib/mood";
import { allMoodFontsClassName } from "@/app/fonts/mood-fonts";
import { useSession } from "@/lib/session-context";
import type { TenantBrandingDto } from "@/types/tenant";
import { parseTenantTheme } from "@/lib/tenant-theme";
import { BackgroundSection } from "./background-section";
import { LegalSettingsSection } from "./legal-section";

/**
 * `/settings` (Hito 7, Tanda 3, Fase 6 frontend — "Ajustes de Negocio").
 * Lets a `TENANT_ADMIN` edit their tenant's visual branding
 * (`logoUrl`/`primaryColor`/`secondaryColor`) via the new
 * `PATCH /api/tenants/:id/branding` endpoint (Fase 6 backend, already
 * accepted by the CEO).
 *
 * WHY a second, client-side fetch of the same tenant
 * `app/(dashboard)/layout.tsx` already fetched server-side: that layout's
 * `getTenantBranding()` (`lib/api-server.ts`) is Server-Component-only (it
 * calls `next/headers#cookies()`, which throws on the client) — it exists
 * to theme the WHOLE dashboard shell once per request, before this page
 * (or any page) even renders. This screen needs its OWN client-side copy
 * because it needs to MUTATE it (a form + `PATCH`), so it's a Client
 * Component — same "fetch-on-mount via `lib/api-client.ts`" pattern every
 * other business screen in this app already uses
 * (`/resources`/`/services`/`/clients`/`/team`), just against
 * `GET /api/tenants/:id` with `useSession().tenantId` instead of a
 * `/api/<entity>` list endpoint. Not a real duplication: two different
 * layers (SSR theming for the session vs. this form's own working copy).
 *
 * PERMISSION MODEL — deliberately DIFFERENT from `/team` (Fase 5): verified
 * against `apps/api/src/routes/tenant.routes.ts` before writing this —
 * `GET /api/tenants/:id` only requires `authenticate` (ANY role), while
 * `PATCH /api/tenants/:id/branding` requires `authorize('TENANT_ADMIN')`.
 * So unlike `/team` (where `TENANT_STAFF` has NO access at all, not even
 * read, and the screen shows a "sin permiso" message instead of fetching),
 * here a `TENANT_STAFF` CAN see this screen — the fetch always runs for
 * both roles. The decision (documented here, as the task brief asked):
 * render the SAME screen for `TENANT_STAFF`, with every input `disabled`
 * and the "Guardar" button replaced by an explanatory note, rather than
 * hiding the screen or showing a blank one — `TENANT_STAFF` gets a
 * legitimate, honest read-only view of the tenant's current branding
 * (consistent with the `/resources`/`/services` precedent from Tanda 1:
 * shared reads, gated mutations), it just can't submit. `useCan` here is
 * UX only, same caveat as everywhere else — `apps/api`'s `authorize()` is
 * the real, only enforcement (re-verified by forced `curl` in the Fase 6
 * backend closing doc).
 */
const HEX_COLOR_PATTERN = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** Mirrors `apps/api/src/schemas/tenant.schema.ts#updateTenantBrandingSchema`'s
 * `logoUrl` rule (`z.string().url().nullable()`) — client-side UX
 * pre-check only. An empty string here means "no logo" (sent as `null` in
 * the `PATCH` body, see `onValid`), so it's valid too, unlike a plain
 * `z.string().url()` would allow. Uses the browser's own `URL` constructor
 * instead of a hand-rolled regex — same level of "basic structural check,
 * not a full domain model" the backend's own predicates apply (root
 * CLAUDE.md section 5).
 */
function isValidUrlOrEmpty(value: string): boolean {
  if (value.trim().length === 0) return true;
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

const settingsFormSchema = z.object({
  logoUrl: z.string().refine(isValidUrlOrEmpty, { message: "El logo debe ser una URL válida, o déjalo vacío." }),
  // Hito 17a: same nullable/unvalidated-host pattern as `logoUrl` above — the
  // backend already accepts this field (`updateTenantBrandingSchema`, Hito
  // 17), only the UI to set it was out of scope until now.
  coverImageUrl: z
    .string()
    .refine(isValidUrlOrEmpty, { message: "La imagen de portada debe ser una URL válida, o déjala vacía." }),
  primaryColor: z.string().refine((value) => HEX_COLOR_PATTERN.test(value), {
    message: "El color primario debe ser un hex válido (ej. #1a2b3c).",
  }),
  secondaryColor: z.string().refine((value) => HEX_COLOR_PATTERN.test(value), {
    message: "El color secundario debe ser un hex válido (ej. #1a2b3c).",
  }),
  // `z.enum` mirrors the backend's `updateTenantBrandingSchema#mood` exactly
  // (`apps/api/src/schemas/tenant.schema.ts`) — a small closed list, not an
  // open format, so no separate predicate function is needed on this side.
  mood: z.enum(MOOD_VALUES),
  // Hito 21f: `""` = the Mood's own background, otherwise a hex colour (`configJson.theme` on the API).
  dashboardBackground: z.string().refine((value) => value.trim() === "" || HEX_COLOR_PATTERN.test(value.trim()), {
    message: "El fondo debe ser un hex válido (ej. #f5efe6), o déjalo vacío.",
  }),
  siteBackground: z.string().refine((value) => value.trim() === "" || HEX_COLOR_PATTERN.test(value.trim()), {
    message: "El fondo debe ser un hex válido (ej. #f5efe6), o déjalo vacío.",
  }),
});

/** Form value of a background field -> body of the `PATCH` (`null` = the Mood's own background). */
function backgroundOrNull(value: string): string | null {
  return value.trim().length > 0 ? value.trim() : null;
}

/** The form values a saved tenant maps to. */
function toFormValues(tenant: TenantBrandingDto): SettingsFormValues {
  const theme = parseTenantTheme(tenant.configJson);
  return {
    logoUrl: tenant.logoUrl ?? "",
    coverImageUrl: tenant.coverImageUrl ?? "",
    primaryColor: tenant.primaryColor,
    secondaryColor: tenant.secondaryColor,
    mood: parseMood(tenant.configJson),
    dashboardBackground: theme.dashboardBackground ?? "",
    siteBackground: theme.siteBackground ?? "",
  };
}

type SettingsFormValues = z.infer<typeof settingsFormSchema>;

export default function SettingsPage() {
  const { tenantId } = useSession();
  const isAdmin = useCan("TENANT_ADMIN");
  const router = useRouter();

  const [tenant, setTenant] = useState<TenantBrandingDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Same fetch-on-mount shape as `/resources`/`/services`/`/clients`/`/team`
  // (Hito 7) — see those files' doc comments for why
  // (`react-hooks/set-state-in-effect`, `cancelled` flag guards a
  // set-after-unmount). Unlike `/team`, this ALWAYS runs regardless of
  // role — `GET /api/tenants/:id` is readable by both (see module doc
  // comment).
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await apiGet<TenantBrandingDto>(`/api/tenants/${tenantId}`);
        if (!cancelled) setTenant(data);
      } catch {
        if (!cancelled) setLoadError("No se pudo cargar la información de tu negocio.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [tenantId]);

  const {
    register,
    handleValidatedSubmit,
    reset,
    watch,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useZodForm(settingsFormSchema, {
    defaultValues: {
      logoUrl: "",
      coverImageUrl: "",
      primaryColor: "#000000",
      secondaryColor: "#000000",
      mood: "contemporaneo",
      dashboardBackground: "",
      siteBackground: "",
    },
  });

  useEffect(() => {
    if (tenant) {
      reset(toFormValues(tenant));
    }
  }, [tenant, reset]);

  const watchedLogoUrl = watch("logoUrl");
  const watchedCoverImageUrl = watch("coverImageUrl");
  const watchedPrimaryColor = watch("primaryColor");
  const watchedSecondaryColor = watch("secondaryColor");
  const watchedMood = watch("mood");
  const watchedDashboardBackground = watch("dashboardBackground");
  const watchedSiteBackground = watch("siteBackground");

  /**
   * Live preview (task brief): re-derives the SAME WCAG-accessible pair
   * `app/(dashboard)/layout.tsx` computes server-side for the real theme,
   * from whatever `primaryColor` is currently typed — so the preview is
   * honest about the adjustment that will actually apply, not just the
   * raw color. Purely local to this component (never touches the page's
   * real `--brand-primary`/`--primary`, which `layout.tsx` already set on
   * an ancestor) — `getAccessibleBrandColors` throws on a malformed hex
   * (`lib/contrast.ts#normalizeHex`), which happens transiently while
   * typing a manual hex value, so this is wrapped defensively rather than
   * crashing the page.
   */
  const preview = useMemo(() => {
    try {
      return getAccessibleBrandColors(watchedPrimaryColor, NEUTRAL_SURFACE_HEX);
    } catch {
      return null;
    }
  }, [watchedPrimaryColor]);

  const previewStyle: (CSSProperties & Record<`--${string}`, string>) | undefined = preview
    ? {
        "--brand-primary": preview.brandPrimary,
        "--brand-on-primary": preview.brandOnPrimary,
        "--primary": preview.brandPrimary,
        "--primary-foreground": preview.brandOnPrimary,
      }
    : undefined;

  const isValidSecondaryColor = HEX_COLOR_PATTERN.test(watchedSecondaryColor);

  async function onValid(values: SettingsFormValues) {
    setSaveSuccess(false);
    try {
      const saved = await apiPatch<TenantBrandingDto>(`/api/tenants/${tenantId}/branding`, {
        logoUrl: values.logoUrl.trim().length > 0 ? values.logoUrl : null,
        coverImageUrl: values.coverImageUrl.trim().length > 0 ? values.coverImageUrl : null,
        primaryColor: values.primaryColor,
        secondaryColor: values.secondaryColor,
        mood: values.mood,
        dashboardBackground: backgroundOrNull(values.dashboardBackground),
        siteBackground: backgroundOrNull(values.siteBackground),
      });
      setTenant(saved);
      reset(toFormValues(saved));
      setSaveSuccess(true);
      // Hotfix (`docs/hitos/17d_hotfix_visual_bugs.md`, FIX 1): this PATCH
      // saves logo/cover/colors/mood correctly, but `app/(dashboard)/layout.tsx`
      // (the Server Component that reads `tenant.configJson.mood` and the
      // brand colors on every request) only re-runs on navigation/refresh —
      // Next.js does NOT know this client-side mutation invalidated it.
      // Without this call, the save is real (confirmed in the DB) but every
      // OTHER part of the dashboard shell (sidebar logo, `data-mood`,
      // `--brand-primary`) keeps showing the stale value until a manual F5.
      // `router.refresh()` re-fetches the current route's Server Components
      // (this layout included) with the new data, in place, no full reload —
      // it covers ALL branding fields saved here in one call, not just Mood.
      router.refresh();
    } catch (err) {
      setError("primaryColor", {
        type: "server",
        message: isApiRequestError(err) ? err.message : "No se pudieron guardar los ajustes.",
      });
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-ink">Ajustes de negocio</h1>
        <p className="text-sm text-ink-muted">
          Marca visual de tu negocio: logo, colores y fondos. El color primario se usa en toda la aplicación (botones,
          calendario, elementos de marca).
          {!isAdmin && " Solo un Administrador puede guardar cambios — puedes ver los valores actuales."}
        </p>
      </div>

      {loadError && (
        <p role="alert" className="text-sm text-status-cancelled">
          {loadError}
        </p>
      )}

      {isLoading ? (
        <p className="text-sm text-ink-muted">Cargando…</p>
      ) : (
        <form onSubmit={handleValidatedSubmit(onValid)} noValidate className="space-y-6">
          <div className="space-y-4 rounded-lg border border-border bg-card p-4">
            <div className="space-y-1">
              <label htmlFor="settings-logo" className="text-sm font-medium text-ink">
                Logo (URL)
              </label>
              <input
                id="settings-logo"
                type="text"
                placeholder="https://…"
                disabled={!isAdmin}
                className={inputClassName}
                {...register("logoUrl")}
              />
              {errors.logoUrl && (
                <p role="alert" className="text-xs text-status-cancelled">
                  {errors.logoUrl.message}
                </p>
              )}
              {watchedLogoUrl.trim().length > 0 && !errors.logoUrl && (
                // Arbitrary tenant-supplied external URL, not a local/optimizable asset — next/image requires
                // either a static import or a configured remote pattern, neither of which fits here.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={watchedLogoUrl}
                  alt="Vista previa del logo"
                  className="h-10 w-auto rounded border border-border object-contain"
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                  onLoad={(event) => {
                    event.currentTarget.style.display = "";
                  }}
                />
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="settings-cover" className="text-sm font-medium text-ink">
                Imagen de portada (URL)
              </label>
              <input
                id="settings-cover"
                type="text"
                placeholder="https://…"
                disabled={!isAdmin}
                className={inputClassName}
                {...register("coverImageUrl")}
              />
              {errors.coverImageUrl && (
                <p role="alert" className="text-xs text-status-cancelled">
                  {errors.coverImageUrl.message}
                </p>
              )}
              {watchedCoverImageUrl.trim().length > 0 && !errors.coverImageUrl && (
                // Same rationale as the logo preview above: arbitrary external
                // tenant-supplied URL, no next/image remote-pattern allowlist.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={watchedCoverImageUrl}
                  alt="Vista previa de la imagen de portada"
                  className="h-24 w-full rounded border border-border object-cover"
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                  onLoad={(event) => {
                    event.currentTarget.style.display = "";
                  }}
                />
              )}
              <p className="text-xs text-ink-muted">
                Se muestra en la cabecera de la página de tu negocio y junto al formulario de reserva en pantallas anchas (desde 1440 px). Si no hay imagen, se usa tu logo o tu nombre.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="settings-primary" className="text-sm font-medium text-ink">
                  Color primario
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Selector de color primario"
                    disabled={!isAdmin}
                    className="h-9 w-9 shrink-0 cursor-pointer rounded-md border border-input bg-background disabled:cursor-not-allowed"
                    value={HEX_COLOR_PATTERN.test(watchedPrimaryColor) ? watchedPrimaryColor : "#000000"}
                    onChange={(event) =>
                      setValue("primaryColor", event.target.value, { shouldValidate: true, shouldDirty: true })
                    }
                  />
                  <input
                    id="settings-primary"
                    type="text"
                    disabled={!isAdmin}
                    className={inputClassName}
                    {...register("primaryColor")}
                  />
                </div>
                {errors.primaryColor && (
                  // `tactile-error-shake` (`16a` §5.2 "Error"): appears with
                  // NO entrance animation (the message is what matters, seen
                  // immediately) plus a single ≤4px shake — this field also
                  // surfaces the `PATCH` server error (see `onValid`'s catch
                  // block), so a rejected save reads as clearly different
                  // from silence, without a blocking dialog.
                  <p role="alert" className="tactile-error-shake text-xs text-status-cancelled">
                    {errors.primaryColor.message}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="settings-secondary" className="text-sm font-medium text-ink">
                  Color secundario
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Selector de color secundario"
                    disabled={!isAdmin}
                    className="h-9 w-9 shrink-0 cursor-pointer rounded-md border border-input bg-background disabled:cursor-not-allowed"
                    value={isValidSecondaryColor ? watchedSecondaryColor : "#000000"}
                    onChange={(event) =>
                      setValue("secondaryColor", event.target.value, { shouldValidate: true, shouldDirty: true })
                    }
                  />
                  <input
                    id="settings-secondary"
                    type="text"
                    disabled={!isAdmin}
                    className={inputClassName}
                    {...register("secondaryColor")}
                  />
                </div>
                {errors.secondaryColor && (
                  <p role="alert" className="text-xs text-status-cancelled">
                    {errors.secondaryColor.message}
                  </p>
                )}
                <p className="text-xs text-ink-muted">
                  Aún no se usa en ningún elemento visual de la app — se guarda para uso futuro.
                </p>
              </div>
            </div>
          </div>

          <MoodSelector
            value={watchedMood}
            onChange={(mood) => setValue("mood", mood, { shouldValidate: true, shouldDirty: true })}
            disabled={!isAdmin}
            brandPrimary={preview?.brandPrimary ?? watchedPrimaryColor}
            brandOnPrimary={preview?.brandOnPrimary ?? "#ffffff"}
          />

          <BackgroundSection
            dashboardBackground={watchedDashboardBackground}
            siteBackground={watchedSiteBackground}
            onChange={(target, value) => {
              // Not `register`ed (the field is controlled), so a submit-time error is cleared here on edit.
              const field = target === "dashboard" ? "dashboardBackground" : "siteBackground";
              clearErrors(field);
              setValue(field, value, { shouldDirty: true });
            }}
            mood={watchedMood}
            primaryColor={watchedPrimaryColor}
            disabled={!isAdmin}
            errors={{ dashboard: errors.dashboardBackground?.message, site: errors.siteBackground?.message }}
          />

          <div className="rounded-lg border border-border bg-card p-4">
            <p className="mb-3 text-sm font-medium text-ink">
              Vista previa {!isAdmin && <span className="text-ink-muted">(valores actuales)</span>}
            </p>
            {preview ? (
              <>
                <div className="flex flex-wrap items-center gap-3" style={previewStyle}>
                  <Button type="button" variant="default" size="sm">
                    Botón de ejemplo
                  </Button>
                  <span className="rounded-full bg-brand-primary px-2 py-0.5 text-xs font-medium text-brand-on-primary">
                    Insignia de ejemplo
                  </span>
                </div>
                <p className="mt-2 text-xs text-ink-muted">
                  {preview.adjusted
                    ? `El color se ajusta automáticamente para cumplir el contraste mínimo WCAG (contraste final: ${preview.contrastVsSurface.toFixed(2)}:1).`
                    : `Contraste contra el fondo: ${preview.contrastVsSurface.toFixed(2)}:1 (cumple el mínimo WCAG de 3:1).`}
                </p>
              </>
            ) : (
              <p className="text-xs text-ink-muted">Introduce un color primario válido para ver la vista previa.</p>
            )}
          </div>

          {saveSuccess && (
            <p role="status" className="tactile-success text-sm text-status-confirmed-foreground">
              Cambios guardados.
            </p>
          )}

          {isAdmin ? (
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Guardando…" : "Guardar cambios"}
            </Button>
          ) : (
            <p className="text-sm text-ink-muted">Solo un Administrador puede guardar cambios en esta pantalla.</p>
          )}
        </form>
      )}

      {isAdmin && !isLoading && !loadError ? <LegalSettingsSection tenantId={tenantId} slug={tenant?.slug ?? null} /> : null}
    </div>
  );
}

const inputClassName =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";

/**
 * Mood selector (Hito 17a, `16a` §4.3: "el tenant elige un Mood de una lista
 * de 3 con nombre y una vista previa en vivo con SU PROPIO color de marca ya
 * inyectado — nunca una vista previa genérica"). Implemented as a
 * `role="radiogroup"` of 3 buttons, each with `data-mood={value}` on its own
 * preview box — this is the REAL token engine from `app/globals.css`
 * (`[data-mood="..."]`), scoped to just that box, not a hand-drawn mockup —
 * so the radius/spacing/typography shown are the exact values that Mood
 * will apply, honestly, the same "no fake it" discipline `10a`'s decision
 * prototype already established for color contrast. `brandPrimary`/
 * `brandOnPrimary` come from the SAME live preview computation the color
 * section above already derives (`getAccessibleBrandColors`), never a fake
 * placeholder swatch. Labels/descriptions from `lib/mood.ts#MOOD_LABELS` are
 * deliberately business-agnostic (root `CLAUDE.md` §2 / `16` §5: the
 * sector→Mood mapping from the design blueprint must never leak here).
 */
function MoodSelector({
  value,
  onChange,
  disabled,
  brandPrimary,
  brandOnPrimary,
}: {
  value: Mood;
  onChange: (mood: Mood) => void;
  disabled: boolean;
  brandPrimary: string;
  brandOnPrimary: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="mb-1 text-sm font-medium text-ink">Estilo del panel (Mood)</p>
      <p className="mb-3 text-xs text-ink-muted">
        Cambia la composición, la tipografía y los tonos neutros del panel y de tu página de reservas. Tu
        color de marca se mantiene en los acentos.
      </p>
      <div role="radiogroup" aria-label="Estilo del panel" className="grid gap-3 sm:grid-cols-2">
        {MOOD_VALUES.map((mood) => {
          const isSelected = mood === value;
          const { name, description } = MOOD_LABELS[mood];
          return (
            <button
              key={mood}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onChange(mood)}
              className={cn(
                "flex flex-col items-start gap-2 rounded-lg border-2 p-3 text-left outline-none transition-colors",
                `duration-[var(--motion-duration-hover)]`,
                "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60",
                isSelected ? "border-ring bg-accent" : "border-border hover:border-ring/60",
              )}
            >
              {/* The live token preview: `data-mood` here re-triggers the exact
                  `[data-mood="..."]` block in `app/globals.css`, scoped to this
                  box only (custom properties cascade, they don't leak upward).
                  Uses `var(--radius)` DIRECTLY, never `var(--radius-lg)` — a
                  real bug found in browser verification (see
                  `docs/hitos/17b_moods_engine_dashboard.md`): `--radius-lg`
                  (an `@theme inline` token) is substituted ONCE at `:root` and
                  every descendant inherits that frozen value, so redeclaring
                  `--radius` under `[data-mood]` never changes what
                  `--radius-lg` resolves to here. Tailwind's OWN `rounded-lg`
                  utility class is unaffected (it compiles straight to
                  `border-radius: var(--radius)`) — only hand-written
                  `var(--radius-lg)` falls into this trap. */}
              <div
                data-mood={mood}
                className={cn(allMoodFontsClassName, "flex h-16 w-full items-center justify-center border border-border-strong bg-surface")}
                style={{ borderRadius: "var(--radius)" }}
                aria-hidden="true"
              >
                <span
                  className="px-3 py-1 text-xs"
                  style={{
                    borderRadius: "var(--radius)",
                    background: brandPrimary,
                    color: brandOnPrimary,
                    fontFamily: "var(--font-mood-heading)",
                    fontWeight: "var(--font-mood-heading-weight)",
                    letterSpacing: "var(--font-mood-heading-tracking)",
                    textTransform: "var(--font-mood-heading-transform)" as CSSProperties["textTransform"],
                  }}
                >
                  Reservas
                </span>
              </div>
              <div>
                <p className="text-sm font-semibold text-ink">{name}</p>
                <p className="text-xs text-ink-muted">{description}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
