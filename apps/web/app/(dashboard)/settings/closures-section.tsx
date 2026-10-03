"use client";

import { useEffect, useState } from "react";
import type { BusinessClosure } from "@core-reservas/types";
import { Button } from "@/components/ui/button";
import { apiGet, apiPatch } from "@/lib/api-client";

/** Mirrors `apps/api/src/validation/closure.rules.ts#CLOSURE_LIMITS` (keep in sync by hand). */
const CLOSURE_LIMITS = { count: 24, label: 60, spanDays: 120 } as const;

interface ClosureRow {
  key: number;
  startsOn: string;
  endsOn: string;
  label: string;
}

let nextKey = 0;

function toRow(closure: BusinessClosure): ClosureRow {
  nextKey += 1;
  return { key: nextKey, startsOn: closure.startsOn, endsOn: closure.endsOn, label: closure.label ?? "" };
}

function spanDays(startsOn: string, endsOn: string): number {
  return Math.round((Date.parse(`${endsOn}T00:00:00Z`) - Date.parse(`${startsOn}T00:00:00Z`)) / 86_400_000) + 1;
}

/** The first problem of one row, in the words the form shows, or `null`. */
function rowError(row: ClosureRow): string | null {
  if (!row.startsOn || !row.endsOn) {
    return "Elige el primer y el último día.";
  }
  if (row.endsOn < row.startsOn) {
    return "El último día no puede ser anterior al primero.";
  }
  if (spanDays(row.startsOn, row.endsOn) > CLOSURE_LIMITS.spanDays) {
    return `Un cierre puede durar como máximo ${CLOSURE_LIMITS.spanDays} días.`;
  }
  if (row.label.trim().length > CLOSURE_LIMITS.label) {
    return `El motivo admite como máximo ${CLOSURE_LIMITS.label} caracteres.`;
  }
  return null;
}

/** Today on the device's calendar, `YYYY-MM-DD`: only used to mark periods already over. */
function localToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/**
 * "Cierres del negocio" card of `/settings` (Hito 25a, F7). `TENANT_ADMIN` only: the parent renders it only for
 * admins. Holidays or any period the whole business is closed: the booking page offers no time on those days, the
 * API rejects public requests for them and the web page announces the next one. Bookings made from the panel are
 * not blocked (same as the opening hours). Saves the whole list.
 */
export function ClosuresSettingsSection({ tenantId }: { tenantId: string }) {
  const [rows, setRows] = useState<ClosureRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await apiGet<{ closures: BusinessClosure[] }>(`/api/tenants/${tenantId}/closures`);
        if (!cancelled) setRows(data.closures.map(toRow));
      } catch {
        if (!cancelled) setLoadError("No se pudieron cargar los cierres.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [tenantId]);

  function update(key: number, patch: Partial<Omit<ClosureRow, "key">>) {
    setSaveSuccess(false);
    setRows((current) =>
      current.map((row) => {
        if (row.key !== key) return row;
        const next = { ...row, ...patch };
        // Picking a first day after the last one moves the last one along (the usual single-day closure).
        if (patch.startsOn && (!next.endsOn || next.endsOn < patch.startsOn)) {
          next.endsOn = patch.startsOn;
        }
        return next;
      }),
    );
  }

  function addRow() {
    setSaveSuccess(false);
    nextKey += 1;
    setRows((current) => [...current, { key: nextKey, startsOn: "", endsOn: "", label: "" }]);
  }

  function removeRow(key: number) {
    setSaveSuccess(false);
    setRows((current) => current.filter((row) => row.key !== key));
  }

  async function save() {
    setSaveSuccess(false);
    setSaveError(null);
    if (rows.some((row) => rowError(row) !== null)) {
      setShowErrors(true);
      return;
    }
    setIsSaving(true);
    try {
      const saved = await apiPatch<{ closures: BusinessClosure[] }>(`/api/tenants/${tenantId}/closures`, {
        closures: rows.map((row) => ({ startsOn: row.startsOn, endsOn: row.endsOn, label: row.label.trim() || null })),
      });
      setRows(saved.closures.map(toRow));
      setShowErrors(false);
      setSaveSuccess(true);
    } catch {
      setSaveError("No se pudieron guardar los cierres. Revisa las fechas e inténtalo de nuevo.");
    } finally {
      setIsSaving(false);
    }
  }

  const today = localToday();

  return (
    <section aria-labelledby="settings-closures-title" className="space-y-4 rounded-lg border border-border bg-card p-4">
      <div>
        <h2 id="settings-closures-title" className="text-sm font-semibold text-ink">
          Cierres del negocio
        </h2>
        <p className="text-xs text-ink-muted">
          Vacaciones, festivos o cualquier día en que cierra todo el negocio. Esos días tu página de reservas no ofrece
          horas y tu web avisa del próximo cierre tres semanas antes. Desde el panel puedes seguir creando reservas.
        </p>
      </div>

      {loadError ? (
        <p role="alert" className="text-sm text-status-cancelled">
          {loadError}
        </p>
      ) : isLoading ? (
        <p className="text-sm text-ink-muted">Cargando…</p>
      ) : (
        <div className="space-y-4">
          {rows.length === 0 ? <p className="text-sm text-ink-muted">No tienes ningún cierre previsto.</p> : null}
          <ul className="space-y-3">
            {rows.map((row, index) => {
              const error = showErrors ? rowError(row) : null;
              const past = row.endsOn !== "" && row.endsOn < today;
              const id = `settings-closure-${row.key}`;
              return (
                <li key={row.key} className="space-y-3 rounded-md border border-border p-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label htmlFor={`${id}-start`} className="text-sm font-medium text-ink">
                        Primer día
                      </label>
                      <input
                        id={`${id}-start`}
                        type="date"
                        value={row.startsOn}
                        onChange={(event) => update(row.key, { startsOn: event.target.value })}
                        className={inputClassName}
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor={`${id}-end`} className="text-sm font-medium text-ink">
                        Último día
                      </label>
                      <input
                        id={`${id}-end`}
                        type="date"
                        value={row.endsOn}
                        min={row.startsOn || undefined}
                        onChange={(event) => update(row.key, { endsOn: event.target.value })}
                        className={inputClassName}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="min-w-48 flex-1 space-y-1">
                      <label htmlFor={`${id}-label`} className="text-sm font-medium text-ink">
                        Motivo <span className="font-normal text-ink-muted">(opcional, lo ven tus clientes)</span>
                      </label>
                      <input
                        id={`${id}-label`}
                        type="text"
                        value={row.label}
                        maxLength={CLOSURE_LIMITS.label}
                        placeholder="Vacaciones de verano"
                        onChange={(event) => update(row.key, { label: event.target.value })}
                        className={inputClassName}
                      />
                    </div>
                    <Button type="button" variant="outline" onClick={() => removeRow(row.key)} aria-label={`Quitar el cierre ${index + 1}`}>
                      Quitar
                    </Button>
                  </div>
                  {past ? <p className="text-xs text-ink-muted">Ya ha pasado. Puedes quitarlo.</p> : null}
                  {error ? (
                    <p role="alert" className="text-xs text-status-cancelled">
                      {error}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="outline" onClick={addRow} disabled={rows.length >= CLOSURE_LIMITS.count}>
              Añadir cierre
            </Button>
            <Button type="button" onClick={() => void save()} disabled={isSaving}>
              {isSaving ? "Guardando…" : "Guardar cierres"}
            </Button>
          </div>
          {rows.length >= CLOSURE_LIMITS.count ? (
            <p className="text-xs text-ink-muted">Has llegado al máximo de {CLOSURE_LIMITS.count} cierres. Quita los que ya han pasado.</p>
          ) : null}

          {saveError ? (
            <p role="alert" className="text-sm text-status-cancelled">
              {saveError}
            </p>
          ) : null}
          {saveSuccess ? (
            <p role="status" className="tactile-success text-sm text-status-confirmed-foreground">
              Cierres guardados.
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}

const inputClassName =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";
