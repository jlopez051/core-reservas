"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { createAppColumnHelper, DataTable } from "@/components/ui/data-table";
import { InitialsAvatar } from "@/components/dashboard/initials-avatar";
import { SegmentBadge } from "@/components/dashboard/segment-badge";
import { TagPill } from "@/components/dashboard/tag-pill";
import { useCan } from "@/hooks/use-can";
import { useCrmUsers } from "@/hooks/use-crm-users";
import { crmExportUrl, fetchCrmTags } from "@/lib/crm-api";
import { CRM_SEGMENT_DESCRIPTIONS, CRM_SEGMENT_LABELS, formatCrmDate } from "@/lib/crm-format";
import { formatCurrencyAmount } from "@/lib/finanzas-format";
import { cn } from "@/lib/utils";
import {
  CRM_SEGMENTS,
  type CrmListRow,
  type CrmSegment,
  type CrmSortField,
  type CrmSortOrder,
  type CrmTag,
} from "@/types/crm";
import { ClientFormDialog } from "./client-form-dialog";

/**
 * `/clients` — CRM listing (Hito 20, `docs/hitos/20a_crm_propuesta_alcance.md` §2.2).
 * Reads `GET /api/crm/users` (search, segment filter, sort, server-side
 * pagination; tenant always from the session). Each name links to the
 * profile `/clients/[id]`, where editing now lives.
 *
 * Both roles can list, search and filter. "Exportar CSV" is shown only to
 * `TENANT_ADMIN`, matching `GET /api/crm/users/export.csv` (`crm.routes.ts`).
 * No delete action: `DELETE /api/users/:id` does not exist (founder decision).
 */

const PAGE_SIZE = 25;

const SORT_OPTIONS: { value: `${CrmSortField}:${CrmSortOrder}`; label: string }[] = [
  { value: "name:asc", label: "Nombre (A-Z)" },
  { value: "lastVisitAt:desc", label: "Última visita (reciente)" },
  { value: "lastVisitAt:asc", label: "Última visita (antigua)" },
  { value: "visitCount:desc", label: "Más visitas" },
  { value: "totalSpent:desc", label: "Más gasto" },
  { value: "createdAt:desc", label: "Alta más reciente" },
];

const columnHelper = createAppColumnHelper<CrmListRow>();

const inputClassName =
  "h-9 rounded-md border border-border bg-surface px-3 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring";

export default function ClientsPage() {
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState<CrmSegment | undefined>(undefined);
  const [tagId, setTagId] = useState<string>("");
  const [tags, setTags] = useState<CrmTag[]>([]);
  const canExport = useCan("TENANT_ADMIN");
  const [sortKey, setSortKey] = useState<(typeof SORT_OPTIONS)[number]["value"]>("name:asc");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);

  const [sort, order] = sortKey.split(":") as [CrmSortField, CrmSortOrder];
  const listParams = { search, segment, tagId: tagId || undefined, sort, order, page, pageSize: PAGE_SIZE };
  const { data, isLoading, error } = useCrmUsers(listParams, reloadKey);

  // Tag catalog for the filter. A failure only hides the filter.
  useEffect(() => {
    let cancelled = false;
    fetchCrmTags()
      .then((result) => {
        if (!cancelled) setTags(result);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const items = useMemo(() => data?.items ?? [], [data]);
  const currencyCode = data?.currencyCode ?? "EUR";
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  const selectSegment = useCallback((next: CrmSegment | undefined) => {
    setSegment(next);
    setPage(1);
  }, []);

  const columns = useMemo(
    () => [
      columnHelper.accessor("name", {
        header: "Nombre",
        cell: (info) => (
          <Link
            href={`/clients/${info.row.original.id}`}
            className="flex items-center gap-3 rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            <InitialsAvatar name={info.getValue()} />
            <span className="truncate font-medium">{info.getValue()}</span>
            {info.row.original.unreliable && (
              <span
                className="shrink-0 rounded-full bg-status-no-show px-2 py-0.5 text-xs font-medium text-status-no-show-foreground"
                title="Dos o más reservas sin presentarse en los últimos 12 meses."
              >
                Poco fiable
              </span>
            )}
          </Link>
        ),
      }),
      columnHelper.accessor("phoneNumber", {
        header: "Teléfono",
        // Erased customers (Hito 20f) come with an empty phone.
        cell: (info) => info.getValue() || <span className="text-ink-muted">—</span>,
      }),
      columnHelper.accessor("segment", {
        header: "Segmento",
        cell: (info) => <SegmentBadge segment={info.getValue()} />,
      }),
      columnHelper.accessor("tags", {
        header: "Etiquetas",
        cell: (info) => (
          <div className="flex flex-wrap gap-1">
            {info.getValue().map((tag) => (
              <TagPill key={tag.id} tag={tag} />
            ))}
          </div>
        ),
      }),
      columnHelper.accessor("lastVisitAt", {
        header: "Última visita",
        cell: (info) => formatCrmDate(info.getValue()),
      }),
      columnHelper.accessor("visitCount", {
        header: "Visitas",
        cell: (info) => <span className="tabular-nums">{info.getValue()}</span>,
      }),
      columnHelper.accessor("totalSpent", {
        header: "Gasto total",
        cell: (info) => <span className="tabular-nums">{formatCurrencyAmount(info.getValue(), currencyCode)}</span>,
      }),
    ],
    [currencyCode],
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-ink">Clientes</h1>
          <p className="text-sm text-ink-muted">Tu base de clientes con su actividad. Abre un cliente para ver su ficha.</p>
        </div>
        <Button onClick={() => setDialogOpen(true)}>Nuevo cliente</Button>
      </div>

      <div role="group" aria-label="Filtrar por segmento" className="flex flex-wrap gap-2">
        <SegmentChip active={segment === undefined} onClick={() => selectSegment(undefined)} label="Todos" />
        {CRM_SEGMENTS.map((s) => (
          <SegmentChip
            key={s}
            active={segment === s}
            onClick={() => selectSegment(s)}
            label={CRM_SEGMENT_LABELS[s]}
            count={data?.segmentCounts[s]}
            title={CRM_SEGMENT_DESCRIPTIONS[s]}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="sr-only" htmlFor="crm-search">
          Buscar cliente
        </label>
        <input
          id="crm-search"
          type="search"
          placeholder="Buscar por nombre, teléfono o email"
          className={cn(inputClassName, "w-full sm:w-80")}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <label className="sr-only" htmlFor="crm-sort">
          Ordenar por
        </label>
        <select
          id="crm-sort"
          className={inputClassName}
          value={sortKey}
          onChange={(e) => {
            setSortKey(e.target.value as (typeof SORT_OPTIONS)[number]["value"]);
            setPage(1);
          }}
        >
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        {tags.length > 0 && (
          <>
            <label className="sr-only" htmlFor="crm-tag">
              Filtrar por etiqueta
            </label>
            <select
              id="crm-tag"
              className={inputClassName}
              value={tagId}
              onChange={(e) => {
                setTagId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todas las etiquetas</option>
              {tags.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.userCount})
                </option>
              ))}
            </select>
          </>
        )}
        {canExport && (
          <a
            href={crmExportUrl(listParams)}
            className="ml-auto inline-flex h-9 items-center rounded-md border border-border bg-surface px-3 text-sm font-medium text-ink outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            Exportar CSV
          </a>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-status-cancelled">
          {error}
        </p>
      )}

      {isLoading && !data ? (
        <p className="text-sm text-ink-muted">Cargando…</p>
      ) : (
        <DataTable
          columns={columns}
          data={items}
          emptyMessage={search || segment || tagId ? "Ningún cliente coincide con el filtro." : "Todavía no hay clientes."}
          caption="Clientes"
        />
      )}

      {data && data.total > 0 && (
        <nav aria-label="Paginación" className="flex items-center justify-between gap-4 text-sm text-ink-muted">
          <span className="tabular-nums">
            {data.total} {data.total === 1 ? "cliente" : "clientes"} · página {data.page} de {totalPages}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Anterior
            </Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Siguiente
            </Button>
          </div>
        </nav>
      )}

      <ClientFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        user={null}
        onSaved={() => setReloadKey((k) => k + 1)}
      />
    </div>
  );
}

function SegmentChip({
  active,
  onClick,
  label,
  count,
  title,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count?: number;
  title?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      title={title}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active ? "border-transparent bg-primary text-primary-foreground" : "border-border bg-surface text-ink hover:bg-muted",
      )}
    >
      {label}
      {count !== undefined && <span className="ml-1.5 tabular-nums opacity-80">{count}</span>}
    </button>
  );
}
