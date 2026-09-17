"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { createAppColumnHelper, DataTable } from "@/components/ui/data-table";
import { RoleGate } from "@/components/auth/role-gate";
import { apiDelete, apiGet, isApiRequestError } from "@/lib/api-client";
import type { ResourceDto } from "@/types/resource";
import { ResourceFormDialog } from "./resource-form-dialog";

/**
 * `/resources` (Fase 1) — lists the tenant's `Resource`s (personal/sala
 * reservable), scoped server-side to the authenticated Operator's
 * `tenantId` (never sent by the client, see `resource.controller.ts`).
 * `TENANT_STAFF` sees the same table; only mutation controls
 * (create/edit/deactivate) are gated by `<RoleGate allow={["TENANT_ADMIN"]}>`
 * — UX only, `apps/api`'s `authorize()` is the real enforcement.
 *
 * "Eliminar" in this UI means `DELETE /api/resources/:id`, which the
 * backend implements as a soft-delete (`isActive = false`, row kept, never
 * physically removed) — the copy here always says "Desactivar", never
 * "Eliminar", per the task brief.
 *
 * IMPORTANT (verified against `apps/api/src/repositories/resource.repository.ts`
 * — `findMany()` defaults `includeInactive` to `false`, and
 * `resource.service.ts#listResources` never overrides that): `GET
 * /api/resources` only ever returns ACTIVE resources. A deactivated
 * resource therefore disappears from `GET /api/resources` immediately,
 * even though its row still exists — so this screen removes it from the
 * visible table right after a successful "Desactivar" (`upsertLocal`
 * would be wrong here: it would keep showing a row a fresh page load
 * would never return). This is the "según el filtro esperado" the task
 * brief's verification step calls out.
 */
const columnHelper = createAppColumnHelper<ResourceDto>();

export default function ResourcesPage() {
  const [resources, setResources] = useState<ResourceDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingResource, setEditingResource] = useState<ResourceDto | null>(null);

  // Data-fetch-on-mount effect. Deliberately does NOT call a `useCallback`
  // wrapper that itself calls `setState` synchronously as its first
  // statement (e.g. `setIsLoading(true)`) — `react-hooks/set-state-in-effect`
  // (the React Compiler-era ESLint rule enabled by `eslint-config-next`'s
  // installed version) flags that shape. Every `setState` call below only
  // happens after the `await`, and a `cancelled` flag guards against
  // setting state after unmount (React's own documented data-fetching
  // effect pattern).
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await apiGet<ResourceDto[]>("/api/resources");
        if (!cancelled) setResources(data);
      } catch {
        if (!cancelled) setLoadError("No se pudieron cargar los recursos.");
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
    setEditingResource(null);
    setDialogOpen(true);
  }, []);

  const openEditDialog = useCallback((resource: ResourceDto) => {
    setEditingResource(resource);
    setDialogOpen(true);
  }, []);

  /** Create/edit save handler: upserts by id (list only ever contains
   * active resources, and neither create nor edit can change `isActive`,
   * so an upsert is always correct here — contrast with `handleDeactivate`
   * below). */
  const upsertLocal = useCallback((saved: ResourceDto) => {
    setResources((current) => {
      const exists = current.some((item) => item.id === saved.id);
      return exists ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved];
    });
  }, []);

  const handleDeactivate = useCallback(async (resource: ResourceDto) => {
    setActionError(null);
    try {
      await apiDelete<ResourceDto>(`/api/resources/${resource.id}`);
      // See the module doc comment: GET /api/resources excludes inactive
      // rows, so the correct local update is REMOVAL, not an in-place
      // isActive:false upsert.
      setResources((current) => current.filter((item) => item.id !== resource.id));
    } catch (err) {
      setActionError(isApiRequestError(err) ? err.message : "No se pudo desactivar el recurso.");
    }
  }, []);

  const columns = useMemo(
    () => [
      columnHelper.accessor("name", { header: "Nombre" }),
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
          <h1 className="text-lg font-semibold text-ink">Recursos</h1>
          <p className="text-sm text-ink-muted">
            Personal o salas reservables de tu negocio. &quot;Desactivar&quot; no borra el registro, solo lo
            oculta de este listado.
          </p>
        </div>
        <RoleGate allow={["TENANT_ADMIN"]}>
          <Button onClick={openCreateDialog}>Nuevo recurso</Button>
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
          data={resources}
          emptyMessage="Todavía no hay recursos."
          caption="Recursos"
        />
      )}

      <ResourceFormDialog open={dialogOpen} onOpenChange={setDialogOpen} resource={editingResource} onSaved={upsertLocal} />
    </div>
  );
}
