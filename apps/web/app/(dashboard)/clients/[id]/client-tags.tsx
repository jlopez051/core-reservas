"use client";

import { useState } from "react";
import { TagPill } from "@/components/dashboard/tag-pill";
import { isApiRequestError } from "@/lib/api-client";
import { assignCrmTag, unassignCrmTag } from "@/lib/crm-api";
import type { CrmTag, CrmTagRef } from "@/types/crm";

/**
 * Tags assigned to a customer, with add/remove (Hito 20, parte B). Both roles
 * can assign; managing the catalog itself is `TagCatalogDialog` (admin).
 */
export function ClientTags({
  userId,
  assigned,
  catalog,
  onChange,
}: {
  userId: string;
  assigned: CrmTagRef[];
  catalog: CrmTag[];
  onChange: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const assignedIds = new Set(assigned.map((t) => t.id));
  const available = catalog.filter((t) => !assignedIds.has(t.id));

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
      onChange();
    } catch (err) {
      setError(isApiRequestError(err) ? err.message : "No se pudo actualizar la etiqueta.");
    }
  }

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        {assigned.map((tag) => (
          <TagPill key={tag.id} tag={tag} onRemove={() => void run(() => unassignCrmTag(userId, tag.id))} />
        ))}
        {available.length > 0 && (
          <>
            <label htmlFor="client-add-tag" className="sr-only">
              Añadir etiqueta
            </label>
            <select
              id="client-add-tag"
              value=""
              onChange={(e) => {
                const tagId = e.target.value;
                if (tagId) void run(() => assignCrmTag(userId, tagId));
              }}
              className="h-7 rounded-full border border-dashed border-border bg-surface px-2 text-xs text-ink-muted outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">+ Etiqueta</option>
              {available.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs text-status-cancelled">
          {error}
        </p>
      )}
    </div>
  );
}
