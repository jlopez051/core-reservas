"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { createAppColumnHelper, DataTable } from "@/components/ui/data-table";
import { RoleGate } from "@/components/auth/role-gate";
import { useCan } from "@/hooks/use-can";
import { apiGet, apiPatch, isApiRequestError } from "@/lib/api-client";
import type { OperatorDto } from "@/types/operator";
import type { ResourceDto } from "@/types/resource";
import { OperatorFormDialog } from "./operator-form-dialog";

/**
 * `/team` (Hito 7, Tanda 3, Fase 5) — lists the tenant's `Operator`s
 * (equipo con acceso al panel — root CLAUDE.md section 2: `Operator` is
 * platform/staff-side, never a `User`/cliente final), scoped server-side
 * to the authenticated admin's `tenantId` (never sent by the client, see
 * `operator.controller.ts`).
 *
 * IMPORTANT — DIFFERENT from `/resources`/`/services` (Tanda 1) and
 * `/clients` (Tanda 2): verified directly against
 * `apps/api/src/routes/operator.routes.ts` before writing this screen, and
 * re-confirmed by forced `curl` (see the closing doc): ALL 4 verbs of
 * `/api/operators` — including BOTH `GET`s, not only the mutations —
 * require `authorize('TENANT_ADMIN')` ONLY. A `TENANT_STAFF` gets `403`
 * even on a plain `GET /api/operators` list. Unlike `Resource`/`Service`
 * (where `TENANT_STAFF` gets a real read-only table), there is NO
 * read-only view to offer a `TENANT_STAFF` here — so this screen does not
 * even attempt the fetch for that role (`useCan` below gates the
 * `useEffect` itself, not just the mutation controls), and shows an
 * explicit "sin permiso" message instead of a doomed-to-fail generic load
 * error. `<RoleGate allow={["TENANT_ADMIN"]}>` still wraps every mutation
 * control (defense in depth / consistency with the rest of the app), but
 * the real, only enforcement is `apps/api`'s `authorize()` — the `useCan`
 * gate here is UX only, never treated as security either.
 *
 * No `DELETE /api/operators/:id` at all (same "no DELETE" founder decision
 * as `User`, Hito 4). "Desactivar"/"Activar" is `PATCH { isActive }` in
 * EITHER direction (`updateOperatorSchema` accepts `isActive: boolean`
 * unconditionally, unlike `Resource`/`Service`'s one-way soft-delete) — so
 * this screen renders ONE toggle button per row that flips label
 * ("Desactivar" ↔ "Activar") based on the operator's CURRENT `isActive`,
 * never a row-removing "Desactivar".
 *
 * IMPORTANT (verified against `apps/api/src/repositories/operator.repository.ts#findMany`
 * — no `isActive` filter at all, unlike `resource.repository.ts`/
 * `service.repository.ts`): `GET /api/operators` returns EVERY operator,
 * active or not. So both the create/edit save handler AND the toggle
 * handler are always a plain upsert-by-id — never a row removal (contrast
 * with `/resources`/`/services`'s `handleDeactivate`).
 *
 * Hito 21c (unified staff list): each account shows its visible name and the
 * resource it works as, and links to its sheet `/team/[id]`. Below, the
 * "Personas sin cuenta" list shows `PERSON` resources no account is linked
 * to (people who are booked but do not use the panel).
 */
const columnHelper = createAppColumnHelper<OperatorDto>();

const ROLE_LABELS: Record<OperatorDto["role"], string> = {
  TENANT_ADMIN: "Administrador",
  TENANT_STAFF: "Personal",
};

export default function TeamPage() {
  const isAdmin = useCan("TENANT_ADMIN");
  const [operators, setOperators] = useState<OperatorDto[]>([]);
  // Starts `false` for a non-admin (the effect below never fetches for
  // that role at all — see the module doc comment) so the "Cargando…"
  // state never appears for a role that will only ever see the
  // "sin permiso" message. `useSession()` (which `useCan` reads) is
  // populated synchronously from a server-rendered prop
  // (`app/(dashboard)/layout.tsx`), not fetched, so `isAdmin` is already
  // correct on this very first render — no effect needed to reconcile it.
  const [isLoading, setIsLoading] = useState(isAdmin);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingOperator, setEditingOperator] = useState<OperatorDto | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [resources, setResources] = useState<ResourceDto[] | null>(null);

  // Same fetch-on-mount shape as `/resources`/`/services`/`/clients` (Hito 7
  // Tanda 1/2) — see those files' doc comments for why
  // (`react-hooks/set-state-in-effect`, `cancelled` flag guards a
  // set-after-unmount). UNLIKE those screens, this effect is a no-op for a
  // non-admin (see the module doc comment): a `TENANT_STAFF` never even
  // issues the `GET /api/operators` call, since it is guaranteed to come
  // back `403` for that role — and skipping it here means no `setState`
  // call happens at all in that branch, keeping this effect clear of
  // `react-hooks/set-state-in-effect` the same way the other screens'
  // fetch effects already are.
  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    async function load() {
      try {
        const [data, resourceList] = await Promise.all([
          apiGet<OperatorDto[]>("/api/operators"),
          apiGet<ResourceDto[]>("/api/resources").catch(() => null),
        ]);
        if (!cancelled) {
          setOperators(data);
          setResources(resourceList);
        }
      } catch {
        if (!cancelled) setLoadError("No se pudieron cargar los operadores.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const openCreateDialog = useCallback(() => {
    setEditingOperator(null);
    setDialogOpen(true);
  }, []);

  const openEditDialog = useCallback((operator: OperatorDto) => {
    setEditingOperator(operator);
    setDialogOpen(true);
  }, []);

  /** Create/edit/toggle save handler: `GET /api/operators` returns every
   * operator regardless of `isActive` (see the module doc comment), so an
   * upsert-by-id is always correct here — no "disappears after mutation"
   * case to special-case like `/resources`/`/services`. */
  const upsertLocal = useCallback((saved: OperatorDto) => {
    setOperators((current) => {
      const exists = current.some((item) => item.id === saved.id);
      return exists ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved];
    });
  }, []);

  const handleToggleActive = useCallback(
    async (operator: OperatorDto) => {
      setActionError(null);
      setTogglingId(operator.id);
      try {
        const saved = await apiPatch<OperatorDto>(`/api/operators/${operator.id}`, { isActive: !operator.isActive });
        upsertLocal(saved);
      } catch (err) {
        setActionError(isApiRequestError(err) ? err.message : "No se pudo actualizar el estado del operador.");
      } finally {
        setTogglingId(null);
      }
    },
    [upsertLocal],
  );

  const resourceNames = useMemo(() => new Map((resources ?? []).map((r) => [r.id, r.name])), [resources]);
  const peopleWithoutAccount = useMemo(() => {
    const linked = new Set(operators.map((operator) => operator.resourceId).filter((id): id is string => id !== null));
    return (resources ?? []).filter((resource) => resource.kind === "PERSON" && !linked.has(resource.id));
  }, [operators, resources]);

  const columns = useMemo(
    () => [
      columnHelper.accessor("email", {
        header: "Nombre",
        cell: ({ row }) => (
          <div className="min-w-0">
            <Link
              href={`/team/${row.original.id}`}
              className="font-medium text-ink underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              {row.original.displayName ?? row.original.email}
            </Link>
            {row.original.displayName && <p className="truncate text-xs text-ink-muted">{row.original.email}</p>}
          </div>
        ),
      }),
      columnHelper.accessor("role", { header: "Rol", cell: (info) => ROLE_LABELS[info.getValue()] }),
      columnHelper.accessor("resourceId", {
        header: "Agenda",
        cell: (info) => {
          const resourceId = info.getValue();
          const name = resourceId ? resourceNames.get(resourceId) : undefined;
          return resourceId && name ? (
            <Link href={`/resources/${resourceId}`} className="text-ink underline-offset-2 hover:underline">
              {name}
            </Link>
          ) : (
            <span className="text-ink-muted">—</span>
          );
        },
      }),
      columnHelper.accessor("isActive", {
        header: "Estado",
        cell: (info) => (
          <span
            className={
              info.getValue()
                ? "rounded-full bg-status-confirmed px-2 py-0.5 text-xs font-medium text-status-confirmed-foreground"
                : "rounded-full bg-status-cancelled px-2 py-0.5 text-xs font-medium text-status-cancelled-foreground"
            }
          >
            {info.getValue() ? "Activo" : "Inactivo"}
          </span>
        ),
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
              <Button
                variant={row.original.isActive ? "destructive" : "outline"}
                size="sm"
                disabled={togglingId === row.original.id}
                onClick={() => void handleToggleActive(row.original)}
              >
                {togglingId === row.original.id ? "…" : row.original.isActive ? "Desactivar" : "Activar"}
              </Button>
            </div>
          </RoleGate>
        ),
      }),
    ],
    [openEditDialog, handleToggleActive, togglingId, resourceNames],
  );

  if (!isAdmin) {
    // See the module doc comment: `GET /api/operators` is `403` for
    // `TENANT_STAFF` too (unlike every other screen in this app), so
    // there is no partial/read-only view to fall back to here — this is
    // reached only by a `TENANT_STAFF` navigating to `/team` directly by
    // URL (the sidebar already hides the nav item for that role).
    return (
      <div className="space-y-2">
        <h1 className="text-lg font-semibold text-ink">Equipo</h1>
        <p role="alert" className="text-sm text-ink-muted">
          No tienes permiso para ver esta sección. Solo un Administrador puede gestionar el equipo.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-ink">Equipo</h1>
          <p className="text-sm text-ink-muted">
            Las cuentas con acceso al panel y la agenda con la que trabaja cada una. &quot;Desactivar&quot; no borra
            el registro — puedes volver a &quot;Activar&quot; cuando quieras.
          </p>
        </div>
        <RoleGate allow={["TENANT_ADMIN"]}>
          <Button onClick={openCreateDialog}>Nuevo operador</Button>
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
        <DataTable columns={columns} data={operators} emptyMessage="Todavía no hay operadores." caption="Equipo" />
      )}

      {!isLoading && peopleWithoutAccount.length > 0 && (
        <section aria-labelledby="people-without-account" className="space-y-2">
          <h2 id="people-without-account" className="mood-heading text-base text-ink">
            Personas sin cuenta
          </h2>
          <p className="text-sm text-ink-muted">
            Reciben reservas pero no entran al panel. Para darles acceso, crea un operador y vincúlalo desde su ficha.
          </p>
          <ul className="flex flex-wrap gap-2">
            {peopleWithoutAccount.map((resource) => (
              <li key={resource.id}>
                <Link
                  href={`/resources/${resource.id}`}
                  className="inline-block rounded-full border border-border bg-card px-3 py-1 text-sm text-ink hover:bg-muted"
                >
                  {resource.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <OperatorFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        operator={editingOperator}
        onSaved={upsertLocal}
      />
    </div>
  );
}
