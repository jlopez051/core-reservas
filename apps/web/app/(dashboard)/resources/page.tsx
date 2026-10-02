"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { RoleGate } from "@/components/auth/role-gate";
import { InitialsAvatar } from "@/components/dashboard/initials-avatar";
import { apiDelete, apiGet, isApiRequestError } from "@/lib/api-client";
import { formatCurrencyAmount, formatWholePercent } from "@/lib/finanzas-format";
import { formatDayTimeInZone } from "@/lib/resource-format";
import { fetchResourceSummaries } from "@/lib/resource-insights-api";
import { cn } from "@/lib/utils";
import type { ResourceDto, ResourceKind, ResourceSummariesDto, ResourceSummary } from "@/types/resource";
import { RESOURCE_KIND_LABELS, ResourceFormDialog } from "./resource-form-dialog";

/** Hito 21c: list filter. */
type KindFilter = "ALL" | ResourceKind;
const KIND_FILTERS: { value: KindFilter; label: string }[] = [
  { value: "ALL", label: "Todos" },
  { value: "PERSON", label: "Personas" },
  { value: "SPACE", label: "Espacios" },
];

/**
 * `/resources` (Fase 1) — lists the tenant's `Resource`s (personal/sala
 * reservable), scoped server-side to the authenticated Operator's
 * `tenantId` (never sent by the client, see `resource.controller.ts`).
 * `TENANT_STAFF` sees the same grid; only mutation controls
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
 * visible grid right after a successful "Desactivar" (`upsertLocal`
 * would be wrong here: it would keep showing a row a fresh page load
 * would never return). This is the "según el filtro esperado" the task
 * brief's verification step calls out.
 *
 * Hito 17a — DataTable replaced by a Bento card grid (decision documented
 * in `docs/hitos/17b_moods_engine_dashboard.md` "Decisiones por pantalla").
 * `Resource` is a single-column, name-only, small-cardinality entity
 * (`16a` §3.2: "la mayoría de tenants de un SaaS de reservas tiene <20
 * recursos") with no tabular data worth aligning (no numbers, no
 * multi-column comparison) — exactly the case `16a` calls out as NOT
 * needing a table: a row here was already "the most neutral structure
 * possible, zero visual curation" per the design blueprint's own critique
 * of this screen (`16a` §1.2). `MAX_ANIMATED_CARDS` still caps the hover
 * animation on an unusually large resource list (`16c`'s performance
 * limits: no animated entrance for >30-40 visible cards) and gives
 * "Desactivar" more room to read as a deliberate, separate action instead
 * of a cramped table cell.
 *
 * Hotfix (Hito 17, `docs/hitos/17d_hotfix_visual_bugs.md`, FIX 3) — SCOPE
 * ADJUSTMENT, not a bug fix: `17a`/`16a` §3.2 (line 94) DID call for an
 * `InitialsAvatar` on both `Resource` and `User` cards, and this screen
 * implemented that faithfully. The founder later narrowed the scope
 * himself, after seeing both in the running app, to avatars ONLY on
 * `/clients` — plain name here. `InitialsAvatar` was removed from this
 * file (not deleted from the codebase: `components/dashboard/initials-avatar.tsx`
 * is reused as-is by `app/(dashboard)/clients/page.tsx`).
 *
 * Hito 20a: the founder approved bringing the avatar back here ("Aprobado
 * todo" on `docs/hitos/20a_moods_composicion_propuesta.md` §5.3), in all
 * three Moods — a `Resource` is also a lane label on the Contemporáneo
 * timeline and a name on the Artesanal board, and the initials make it
 * findable at a glance.
 *
 * Hito 21b: each card links to the resource sheet (`/resources/[id]`) and
 * shows occupancy and income of the last 4 weeks plus the next booking
 * (`GET /api/resources/insights`). If that call fails the cards still
 * render, just without figures.
 */
const MAX_ANIMATED_CARDS = 40;

export default function ResourcesPage() {
  const [resources, setResources] = useState<ResourceDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingResource, setEditingResource] = useState<ResourceDto | null>(null);
  const [summaries, setSummaries] = useState<ResourceSummariesDto | null>(null);
  const [kindFilter, setKindFilter] = useState<KindFilter>("ALL");
  // The filter only appears when the business has both kinds.
  const hasBothKinds = resources.some((r) => r.kind === "PERSON") && resources.some((r) => r.kind === "SPACE");
  const visibleResources = hasBothKinds && kindFilter !== "ALL" ? resources.filter((r) => r.kind === kindFilter) : resources;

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
    fetchResourceSummaries()
      .then((data) => {
        if (!cancelled) setSummaries(data);
      })
      .catch(() => undefined);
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

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-ink">Recursos</h1>
          <p className="text-sm text-ink-muted">
            Personas, salas o equipos reservables de tu negocio. &quot;Desactivar&quot; no borra el registro, solo
            lo oculta de este listado.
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

      {hasBothKinds && (
        <div role="group" aria-label="Filtrar por tipo" className="flex gap-2">
          {KIND_FILTERS.map((filter) => (
            <Button
              key={filter.value}
              variant={kindFilter === filter.value ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={kindFilter === filter.value}
              onClick={() => setKindFilter(filter.value)}
            >
              {filter.label}
            </Button>
          ))}
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-ink-muted">Cargando…</p>
      ) : resources.length === 0 ? (
        // Empty state as a full Bento cell, not a bare message floating in
        // space (`16a` §3.2: "el estado vacío es una celda de pleno
        // derecho... con una llamada a la acción específica").
        <div className="rounded-lg border border-dashed border-border bg-card p-[var(--space-lg)] text-center">
          <p className="text-sm text-ink-muted">Todavía no hay recursos.</p>
          <RoleGate allow={["TENANT_ADMIN"]}>
            <Button onClick={openCreateDialog} variant="outline" size="sm" className="mt-3">
              Crear el primero
            </Button>
          </RoleGate>
        </div>
      ) : (
        <div
          role="list"
          aria-label="Recursos"
          className="grid grid-cols-1 gap-[var(--space-sm)] sm:grid-cols-2 lg:grid-cols-3"
        >
          {visibleResources.map((resource) => (
            <div
              key={resource.id}
              role="listitem"
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-[var(--space-md)] outline-none",
                resources.length <= MAX_ANIMATED_CARDS &&
                  "transition-transform duration-[var(--motion-duration-hover)] ease-[var(--motion-ease-base)] hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
              )}
            >
              <InitialsAvatar name={resource.name} />
              <div className="min-w-[8rem] flex-1">
                <Link
                  href={`/resources/${resource.id}`}
                  className="block truncate text-sm font-medium text-ink underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  title={resource.name}
                >
                  {resource.name}
                </Link>
                {hasBothKinds && <p className="text-xs text-ink-muted">{RESOURCE_KIND_LABELS[resource.kind]}</p>}
                {summaries && (
                  <ResourceCardFigures
                    summary={summaries.resources.find((item) => item.resourceId === resource.id)}
                    currencyCode={summaries.currencyCode}
                    timeZone={summaries.timeZone}
                  />
                )}
              </div>
              <RoleGate allow={["TENANT_ADMIN"]}>
                <div className="flex shrink-0 gap-2">
                  <Button variant="outline" size="sm" onClick={() => openEditDialog(resource)}>
                    Editar
                  </Button>
                  <Button variant="destructive" size="sm" onClick={() => void handleDeactivate(resource)}>
                    Desactivar
                  </Button>
                </div>
              </RoleGate>
            </div>
          ))}
        </div>
      )}

      <ResourceFormDialog open={dialogOpen} onOpenChange={setDialogOpen} resource={editingResource} onSaved={upsertLocal} />
    </div>
  );
}

/** Occupancy · income of the last 4 weeks, and the next booking (Hito 21b). */
function ResourceCardFigures({
  summary,
  currencyCode,
  timeZone,
}: {
  summary: ResourceSummary | undefined;
  currencyCode: string;
  timeZone: string;
}) {
  if (!summary) return null;
  return (
    <p className="truncate text-xs text-ink-muted tabular-nums">
      {summary.occupancyRate === null ? "—" : formatWholePercent(summary.occupancyRate)} ocupación ·{" "}
      {formatCurrencyAmount(summary.income, currencyCode)}
      {" · "}
      {summary.nextBookingAt ? `próxima ${formatDayTimeInZone(summary.nextBookingAt, timeZone)}` : "sin próximas reservas"}
    </p>
  );
}
