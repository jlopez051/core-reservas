"use client";

import { createColumnHelper, tableFeatures, useTable, type ColumnDef, type RowData } from "@tanstack/react-table";

/**
 * Reusable table pattern (Fase 0) on top of `@tanstack/react-table` v9,
 * already installed since Hito 6. IMPORTANT: v9 is a breaking rewrite of
 * the v8 API most examples online (and most LLM training data) show —
 * verified here directly against the installed package's own migration
 * skill (`node_modules/@tanstack/react-table/skills/migrate-v8-to-v9/SKILL.md`)
 * and type declarations (`node_modules/@tanstack/react-table/dist/*.d.ts`,
 * `node_modules/@tanstack/table-core/dist/**\/*.d.ts`), per root CLAUDE.md's
 * "no invented APIs" rule:
 *
 * - `useReactTable(options)` (v8) → `useTable({ ...options, features })` (v9).
 * - `getCoreRowModel()` (v8 option) → removed; the core row model is
 *   automatic in v9. Optional row models (sorting/filtering/pagination/etc.)
 *   are instead registered as slots inside `tableFeatures({...})` — NOT
 *   needed here, since Resources/Services (Fase 1/2) are small, unpaginated
 *   lists with no client-side sort/filter requirement in this tanda.
 * - Rendering uses `<table.FlexRender header={header} />` /
 *   `<table.FlexRender cell={cell} />` (a method on the table instance
 *   itself), not a standalone `flexRender(...)` call.
 *
 * `dataTableFeatures`/`AppTableFeatures` are a SINGLE shared instance/type
 * for the whole app: every screen builds its columns with
 * `createAppColumnHelper<TData>()` so its `ColumnDef`s type-check against
 * this exact `useTable` call inside `<DataTable>`.
 */
const dataTableFeatures = tableFeatures({});

export type AppTableFeatures = typeof dataTableFeatures;

export function createAppColumnHelper<TData extends RowData>() {
  return createColumnHelper<AppTableFeatures, TData>();
}

/**
 * A single screen's columns array mixes different cell value types
 * (`string`, `number`, `boolean`, a valueless `display` column for row
 * actions...) in one array, so `TValue` can't be pinned to one concrete
 * type here. `@tanstack/react-table` itself faces the exact same
 * constraint and resolves it with `any` at this exact spot — see
 * `ColumnHelper.columns()`'s own signature in
 * `node_modules/@tanstack/table-core/dist/helpers/columnHelper.d.ts`
 * (`columns: <TColumns extends ReadonlyArray<ColumnDef<TFeatures, TData, any>>>`).
 * This is the one, narrow, documented exception to root CLAUDE.md's "no
 * `any`" rule in this tanda, matching the upstream library's own public
 * contract rather than working around it with something less honest.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AppColumnDef<TData extends RowData> = ColumnDef<AppTableFeatures, TData, any>;

export interface DataTableProps<TData extends RowData> {
  /** Build with `createAppColumnHelper<TData>()` (`.accessor(...)` /
   * `.display(...)`), memoized (`useMemo`) by the caller so the array
   * reference is stable across renders. */
  columns: Array<AppColumnDef<TData>>;
  /** Keep this a stable array reference (e.g. `useState` initialized to
   * `[]`, not an inline `data ?? []` fallback) — a fresh array on every
   * render invalidates the table's internal row model memoization (see
   * the installed v9 "getting-started" skill, "Recreating fallback data
   * each render"). */
  data: TData[];
  emptyMessage?: string;
  /** Optional accessible label for the `<table>` itself (`aria-label`). */
  caption?: string;
}

export function DataTable<TData extends RowData>({
  columns,
  data,
  emptyMessage = "No hay resultados.",
  caption,
}: DataTableProps<TData>) {
  const table = useTable({ features: dataTableFeatures, columns, data });
  const rows = table.getRowModel().rows;

  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <table className="w-full border-collapse text-sm" aria-label={caption}>
        <thead className="bg-muted/60 text-left">
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map((header) => (
                <th key={header.id} scope="col" className="px-4 py-2.5 font-medium text-ink-muted">
                  {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-6 text-center text-ink-muted">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.id} className="border-t border-border">
                {row.getAllCells().map((cell) => (
                  <td key={cell.id} className="px-4 py-2.5 align-middle">
                    <table.FlexRender cell={cell} />
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
