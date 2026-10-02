"use client";

import { CRM_TAG_COLOR_KEYS, type CrmTagColorKey } from "@core-reservas/types";
import { useState } from "react";
import { TagPill } from "@/components/dashboard/tag-pill";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isApiRequestError } from "@/lib/api-client";
import { createCrmTag, deleteCrmTag } from "@/lib/crm-api";
import { CRM_TAG_COLOR_LABELS } from "@/lib/crm-format";
import type { CrmTag } from "@/types/crm";

/** Mirrors `TAG_NAME_MAX_LENGTH` in `apps/api/src/validation/crm-records.rules.ts`. */
const TAG_NAME_MAX_LENGTH = 40;

const inputClassName =
  "h-9 rounded-md border border-border bg-surface px-3 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Tag catalog management (Hito 20, parte B), `TENANT_ADMIN` only — the
 * caller renders it behind `useCan("TENANT_ADMIN")`, and the API enforces it.
 * Deleting a tag removes it from every customer, so it asks to confirm.
 */
export function TagCatalogDialog({
  open,
  onOpenChange,
  catalog,
  onChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  catalog: CrmTag[];
  onChange: () => void;
}) {
  const [name, setName] = useState("");
  const [colorKey, setColorKey] = useState<CrmTagColorKey>("brand");
  const [error, setError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length === 0) return;
    setError(null);
    try {
      await createCrmTag(name.trim(), colorKey);
      setName("");
      onChange();
    } catch (err) {
      setError(isApiRequestError(err) ? err.message : "No se pudo crear la etiqueta.");
    }
  }

  async function remove(tagId: string) {
    setError(null);
    try {
      await deleteCrmTag(tagId);
      setConfirmingId(null);
      onChange();
    } catch (err) {
      setError(isApiRequestError(err) ? err.message : "No se pudo borrar la etiqueta.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Etiquetas</DialogTitle>
          <DialogDescription>Crea las etiquetas que tu equipo podrá asignar a los clientes.</DialogDescription>
        </DialogHeader>
        <form onSubmit={create} className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <label htmlFor="tag-name" className="block text-sm font-medium text-ink">
              Nombre
            </label>
            <input
              id="tag-name"
              value={name}
              maxLength={TAG_NAME_MAX_LENGTH}
              onChange={(e) => setName(e.target.value)}
              className={`${inputClassName} w-full`}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="tag-color" className="block text-sm font-medium text-ink">
              Color
            </label>
            <select
              id="tag-color"
              value={colorKey}
              onChange={(e) => setColorKey(e.target.value as CrmTagColorKey)}
              className={inputClassName}
            >
              {CRM_TAG_COLOR_KEYS.map((k) => (
                <option key={k} value={k}>
                  {CRM_TAG_COLOR_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" disabled={name.trim().length === 0}>
            Crear
          </Button>
        </form>
        {error && (
          <p role="alert" className="text-sm text-status-cancelled">
            {error}
          </p>
        )}
        {catalog.length === 0 ? (
          <p className="text-sm text-ink-muted">Todavía no hay etiquetas.</p>
        ) : (
          <ul className="divide-y divide-border">
            {catalog.map((tag) => (
              <li key={tag.id} className="flex items-center justify-between gap-2 py-2">
                <span className="flex items-center gap-2">
                  <TagPill tag={tag} />
                  <span className="text-xs text-ink-muted tabular-nums">
                    {tag.userCount} {tag.userCount === 1 ? "cliente" : "clientes"}
                  </span>
                </span>
                {confirmingId === tag.id ? (
                  <span className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setConfirmingId(null)}>
                      Cancelar
                    </Button>
                    <Button variant="destructive" size="sm" onClick={() => void remove(tag.id)}>
                      Borrar de todos
                    </Button>
                  </span>
                ) : (
                  <Button variant="ghost" size="sm" onClick={() => setConfirmingId(tag.id)}>
                    Borrar
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
