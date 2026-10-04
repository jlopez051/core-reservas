"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { apiGet, apiPatch, isApiRequestError } from "@/lib/api-client";
import { WEEKDAY_LONG, hoursFromRows, rowsFromHours, type WeeklyHoursRow } from "@/lib/weekly-hours";
import type { WeeklyHoursDto } from "@/types/resource";

/** Mirrors `apps/api/src/schemas/tenant-profile.schema.ts#TENANT_PROFILE_LIMITS` (keep in sync by hand). */
const NAME_MAX = 80;

interface TenantProfileDto {
  name: string;
  businessHours: WeeklyHoursDto | null;
}

/**
 * "Datos del negocio" card of `/settings` (Hito 26b), `TENANT_ADMIN` only (the parent renders it only for admins):
 * the business name and the weekly opening hours, saved with `PATCH /api/tenants/:id/profile`. The hours are the
 * ones the booking page offers and the panel checks; each resource can narrow them in its own sheet. Saving also
 * ticks the first step of «Primeros pasos» on the home screen. `id="negocio"` is the anchor that step links to.
 */
export function ProfileSettingsSection({ tenantId }: { tenantId: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [rows, setRows] = useState<WeeklyHoursRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const tenant = await apiGet<TenantProfileDto>(`/api/tenants/${tenantId}`);
        if (cancelled) return;
        setName(tenant.name);
        setRows(rowsFromHours(tenant.businessHours, null));
      } catch {
        if (!cancelled) setLoadError("No se pudieron cargar los datos del negocio.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [tenantId]);

  function updateRow(index: number, patch: Partial<WeeklyHoursRow>) {
    setSuccess(false);
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSuccess(false);
    setError(null);
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      setError("Escribe el nombre del negocio.");
      return;
    }
    if (!rows.some((row) => row.enabled)) {
      setError("Marca al menos un día de apertura.");
      return;
    }
    const hours = hoursFromRows(rows);
    if (!hours.ok) {
      setError(hours.message);
      return;
    }
    setIsSaving(true);
    try {
      await apiPatch<unknown>(`/api/tenants/${tenantId}/profile`, { name: trimmed, businessHours: hours.hours });
      setName(trimmed);
      setSuccess(true);
      // The shell (sidebar name, agenda hours) is rendered by the dashboard layout on the server.
      router.refresh();
    } catch (err) {
      setError(isApiRequestError(err) && err.status === 400 ? "Revisa el nombre y el horario." : "No se pudo guardar. Inténtalo de nuevo.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section id="negocio" aria-labelledby="settings-profile-title" className="scroll-mt-6 space-y-4 rounded-lg border border-border bg-card p-4">
      <div>
        <h2 id="settings-profile-title" className="text-sm font-semibold text-ink">
          Datos del negocio
        </h2>
        <p className="text-xs text-ink-muted">
          El nombre que ven tus clientes y el horario en que se puede reservar. Cada persona del equipo puede tener un
          horario más corto en su ficha.
        </p>
      </div>

      {loadError ? (
        <p role="alert" className="text-sm text-status-cancelled">
          {loadError}
        </p>
      ) : isLoading ? (
        <p className="text-sm text-ink-muted">Cargando…</p>
      ) : (
        <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="profile-name" className="text-sm font-medium text-ink">
              Nombre del negocio
            </label>
            <input
              id="profile-name"
              type="text"
              value={name}
              maxLength={NAME_MAX}
              onChange={(event) => {
                setSuccess(false);
                setName(event.target.value);
              }}
              className={inputClassName}
            />
          </div>

          <fieldset className="space-y-1.5">
            <legend className="mb-1 text-sm font-medium text-ink">Horario de apertura</legend>
            {rows.map((row, index) => (
              <div key={row.weekday} className="grid grid-cols-[7rem_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={row.enabled}
                    onChange={(event) => updateRow(index, { enabled: event.target.checked })}
                  />
                  {WEEKDAY_LONG[row.weekday]}
                </label>
                <input
                  type="time"
                  aria-label={`${WEEKDAY_LONG[row.weekday]}, apertura`}
                  className={inputClassName}
                  value={row.open}
                  disabled={!row.enabled}
                  onChange={(event) => updateRow(index, { open: event.target.value })}
                />
                <span className="text-sm text-ink-muted">a</span>
                <input
                  type="time"
                  aria-label={`${WEEKDAY_LONG[row.weekday]}, cierre`}
                  className={inputClassName}
                  value={row.close}
                  disabled={!row.enabled}
                  onChange={(event) => updateRow(index, { close: event.target.value })}
                />
              </div>
            ))}
            <p className="text-xs text-ink-muted">Un tramo por día. Para festivos y vacaciones usa «Cierres del negocio».</p>
          </fieldset>

          {error ? (
            <p role="alert" className="text-sm text-status-cancelled">
              {error}
            </p>
          ) : null}
          {success ? (
            <p role="status" className="text-sm text-ink-muted">
              Guardado.
            </p>
          ) : null}

          <Button type="submit" disabled={isSaving}>
            {isSaving ? "Guardando…" : "Guardar datos del negocio"}
          </Button>
        </form>
      )}
    </section>
  );
}

const inputClassName =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";
