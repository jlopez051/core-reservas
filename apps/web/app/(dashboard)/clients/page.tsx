"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { createAppColumnHelper, DataTable } from "@/components/ui/data-table";
import { InitialsAvatar } from "@/components/dashboard/initials-avatar";
import { apiGet } from "@/lib/api-client";
import type { UserDto } from "@/types/user";
import { ClientFormDialog } from "./client-form-dialog";

/**
 * `/clients` (Hito 7, Tanda 2, Fase 3) — lists the tenant's `User`s
 * (clientes finales que reservan, nunca personal/recurso — root CLAUDE.md
 * section 2: `User` = "Cliente final"), scoped server-side to the
 * authenticated Operator's `tenantId` (never sent by the client, see
 * `user.controller.ts`).
 *
 * UNLIKE `/resources`/`/services` (Hito 7 Tanda 1): NO `<RoleGate>` around
 * the mutation controls here. Verified directly against
 * `apps/api/src/routes/user.routes.ts` before writing this screen — every
 * verb (`POST`/`GET`/`GET :id`/`PATCH :id`) requires only
 * `authorize('TENANT_ADMIN', 'TENANT_STAFF')`, i.e. BOTH roles have
 * identical permission on `/api/users`. Gating the "Nuevo cliente"/"Editar"
 * buttons behind `TENANT_ADMIN` here would be actively wrong UX (hiding a
 * control `TENANT_STAFF` is genuinely allowed to use), not just redundant.
 *
 * No "Desactivar"/"Eliminar" action at all: `apps/api` ships no
 * `DELETE /api/users/:id` (founder decision, confirmed in
 * `user.routes.ts`'s own doc comment) — this screen only offers "Editar"
 * (name only; `phoneNumber` is immutable after creation, see
 * `client-form-dialog.tsx`).
 *
 * Hotfix (Hito 17, `docs/hitos/17d_hotfix_visual_bugs.md`, FIX 3) — SCOPE
 * ADJUSTMENT: the founder narrowed `InitialsAvatar` (`16a` §3.2, line 94,
 * originally called for BOTH `Resource` and `User`) to `/clients` only,
 * after seeing both in the running app. Reused as-is from
 * `components/dashboard/initials-avatar.tsx` (`/resources` already had
 * it; not duplicated), rendered inside the "Nombre" column's own `cell`
 * so avatar+name sit in the same `DataTable` cell.
 */
const columnHelper = createAppColumnHelper<UserDto>();

export default function ClientsPage() {
  const [users, setUsers] = useState<UserDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserDto | null>(null);

  // Same fetch-on-mount shape as `/resources`/`/services` (Hito 7 Tanda 1)
  // — see those files' doc comments for why (`react-hooks/set-state-in-effect`,
  // `cancelled` flag guards a set-after-unmount).
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await apiGet<UserDto[]>("/api/users");
        if (!cancelled) setUsers(data);
      } catch {
        if (!cancelled) setLoadError("No se pudieron cargar los clientes.");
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
    setEditingUser(null);
    setDialogOpen(true);
  }, []);

  const openEditDialog = useCallback((user: UserDto) => {
    setEditingUser(user);
    setDialogOpen(true);
  }, []);

  /** Create/edit save handler: `GET /api/users` returns every `User` this
   * tenant has ever created (no `isActive` filter exists — there is no
   * `isActive` field on `User` at all, unlike `Resource`/`Service`), so an
   * upsert-by-id is always correct here — no "disappears after mutation"
   * case to special-case like `/resources`/`/services`'s "Desactivar". */
  const upsertLocal = useCallback((saved: UserDto) => {
    setUsers((current) => {
      const exists = current.some((item) => item.id === saved.id);
      return exists ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved];
    });
  }, []);

  const columns = useMemo(
    () => [
      columnHelper.accessor("name", {
        header: "Nombre",
        cell: (info) => (
          <div className="flex items-center gap-3">
            <InitialsAvatar name={info.getValue()} />
            <span className="truncate">{info.getValue()}</span>
          </div>
        ),
      }),
      columnHelper.accessor("phoneNumber", { header: "Teléfono" }),
      columnHelper.display({
        id: "actions",
        header: "Acciones",
        cell: ({ row }) => (
          <Button variant="outline" size="sm" onClick={() => openEditDialog(row.original)}>
            Editar
          </Button>
        ),
      }),
    ],
    [openEditDialog],
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-ink">Clientes</h1>
          <p className="text-sm text-ink-muted">
            Clientes finales de tu negocio. El teléfono no se puede editar una vez creado el cliente.
          </p>
        </div>
        <Button onClick={openCreateDialog}>Nuevo cliente</Button>
      </div>

      {loadError && (
        <p role="alert" className="text-sm text-status-cancelled">
          {loadError}
        </p>
      )}

      {isLoading ? (
        <p className="text-sm text-ink-muted">Cargando…</p>
      ) : (
        <DataTable columns={columns} data={users} emptyMessage="Todavía no hay clientes." caption="Clientes" />
      )}

      <ClientFormDialog open={dialogOpen} onOpenChange={setDialogOpen} user={editingUser} onSaved={upsertLocal} />
    </div>
  );
}
