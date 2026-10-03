"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { createAppColumnHelper, DataTable } from "@/components/ui/data-table";
import { RoleGate } from "@/components/auth/role-gate";
import { apiDelete, apiGet, isApiRequestError } from "@/lib/api-client";
import type { ServiceDto } from "@/types/service";
import { ServiceFormDialog } from "./service-form-dialog";

/**
 * `/services` (Fase 2) — same exact pattern as `/resources` (Fase 1):
 * lists the tenant's `Service`s (server-scoped by `tenantId`, never sent
 * by the client), `TENANT_STAFF` sees the same read-only table,
 * mutation controls are gated by `<RoleGate allow={["TENANT_ADMIN"]}>`
 * (UX only — `apps/api`'s `authorize()` is the real enforcement), and
 * "Desactivar" maps to `DELETE /api/services/:id` (soft-delete, row kept,
 * never a hard delete).
 *
 * IMPORTANT (verified against
 * `apps/api/src/repositories/service.repository.ts` — `findMany()`
 * defaults `includeInactive` to `false`, and
 * `service.service.ts#listServices` never overrides that): `GET
 * /api/services` only ever returns ACTIVE services. See
 * `app/(dashboard)/resources/page.tsx`'s doc comment for the same
 * reasoning — `handleDeactivate` removes the row locally rather than
 * upserting it with `isActive: false`, matching what a fresh reload would
 * show.
 *
 * Hito 17a — decision (documented in
 * `docs/hitos/17b_moods_engine_dashboard.md` "Decisiones por pantalla"):
 * `DataTable` stays HERE, deliberately NOT converted to Bento cards like
 * `/resources`. Reasoning, per `16a` §1.1/§3.4: `Service` carries 2 genuine
 * NUMBER columns (`durationMin`/`price`) that benefit from column alignment
 * and right-aligned tabular figures — exactly the "cifras tabulares
 * alineadas a la derecha" pattern `16a` §3.4 calls out as the correct
 * treatment for dense numeric data, not a card grid (which would force
 * those 2 numbers into unaligned prose per card, a real regression for
 * comparing services at a glance). `DataTable` (`components/ui/data-table.tsx`)
 * already renders with `rounded-lg` (Tailwind utility → `var(--radius-lg)`
 * → `app/globals.css`'s `[data-mood]` block), so it already re-skins per
 * Mood with ZERO changes needed here — no bento treatment was skipped by
 * omission, it was evaluated and rejected for THIS screen's data shape.
 */
const columnHelper = createAppColumnHelper<ServiceDto>();

export default function ServicesPage() {
  const [services, setServices] = useState<ServiceDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceDto | null>(null);

  // See `app/(dashboard)/resources/page.tsx` for why this effect is
  // shaped this way (`react-hooks/set-state-in-effect`): no `setState`
  // call happens synchronously before an `await`, and a `cancelled` flag
  // guards against setting state after unmount.
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await apiGet<ServiceDto[]>("/api/services");
        if (!cancelled) setServices(data);
      } catch {
        if (!cancelled) setLoadError("No se pudieron cargar los servicios.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const openCreateDialog = useCallback(() => {
    setEditingService(null);
    setDialogOpen(true);
  }, []);

  const openEditDialog = useCallback((service: ServiceDto) => {
    setEditingService(service);
    setDialogOpen(true);
  }, []);

  /** Create/edit save handler: upserts by id (list only ever contains
   * active services, and neither create nor edit can change `isActive`,
   * so an upsert is always correct here — contrast with `handleDeactivate`
   * below). */
  const upsertLocal = useCallback((saved: ServiceDto) => {
    setServices((current) => {
      const exists = current.some((item) => item.id === saved.id);
      return exists ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved];
    });
  }, []);

  const handleDeactivate = useCallback(async (service: ServiceDto) => {
    setActionError(null);
    try {
      await apiDelete<ServiceDto>(`/api/services/${service.id}`);
      // See the module doc comment: GET /api/services excludes inactive
      // rows, so the correct local update is REMOVAL, not an in-place
      // isActive:false upsert.
      setServices((current) => current.filter((item) => item.id !== service.id));
    } catch (err) {
      setActionError(isApiRequestError(err) ? err.message : "No se pudo desactivar el servicio.");
    }
  }, []);

  const columns = useMemo(
    () => [
      columnHelper.accessor("name", {
        header: "Nombre",
        // Hito 23a: the name opens the service sheet.
        cell: (info) => (
          <Link
            href={`/services/${info.row.original.id}`}
            className="font-medium text-ink underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {info.getValue()}
          </Link>
        ),
      }),
      columnHelper.accessor("durationMin", {
        header: "Duración",
        cell: (info) => `${info.getValue()} min`,
      }),
      columnHelper.accessor("price", {
        header: "Precio",
        cell: (info) => Number(info.getValue()).toFixed(2),
      }),
      columnHelper.display({
        id: "actions",
        header: "Acciones",
        cell: ({ row }) => (
          <RoleGate allow={["TENANT_ADMIN"]} fallback={<span className="text-xs text-ink-disabled">—</span>}>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => openEditDialog(row.original)}>
                Editar
              </Button>
              <Button variant="destructive" size="sm" onClick={() => void handleDeactivate(row.original)}>
                Desactivar
              </Button>
            </div>
          </RoleGate>
        ),
      }),
    ],
    [openEditDialog, handleDeactivate],
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-ink">Servicios</h1>
          <p className="text-sm text-ink-muted">
            Servicios ofrecidos por tu negocio. &quot;Desactivar&quot; no borra el registro, solo lo oculta
            de este listado.
          </p>
        </div>
        <RoleGate allow={["TENANT_ADMIN"]}>
          <Button onClick={openCreateDialog}>Nuevo servicio</Button>
        </RoleGate>
      </div>

      {loadError && (
        <p role="alert" className="text-sm text-status-cancelled">
          {loadError}
        </p>
      )}
      {actionError && (
        <p role="alert" className="text-sm text-status-cancelled">
          {actionError}
        </p>
      )}

      {isLoading ? (
        <p className="text-sm text-ink-muted">Cargando…</p>
      ) : (
        <DataTable
          columns={columns}
          data={services}
          emptyMessage="Todavía no hay servicios."
          caption="Servicios"
        />
      )}

      <ServiceFormDialog open={dialogOpen} onOpenChange={setDialogOpen} service={editingService} onSaved={upsertLocal} />
    </div>
  );
}
