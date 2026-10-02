"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { apiPatch, isApiRequestError } from "@/lib/api-client";
import type { OperatorDto } from "@/types/operator";
import type { ResourceDto } from "@/types/resource";

/** Mirrors the 80-character limit of `updateOperatorSchema#displayName` (`apps/api`). */
const DISPLAY_NAME_MAX_LENGTH = 80;

/**
 * Visible name and linked agenda of an account (Hito 21c):
 * `PATCH /api/operators/:id { displayName, resourceId }`. An empty name sends
 * `null` (the email is shown); "Sin agenda" sends `resourceId: null`. Email,
 * password and role stay in the `/team` dialog.
 */
export function StaffProfileForm({
  operator,
  resources,
  onSaved,
}: {
  operator: OperatorDto;
  /** Resources this account may link to (not linked to another account). */
  resources: ResourceDto[];
  onSaved: (operator: OperatorDto) => void;
}) {
  const [displayName, setDisplayName] = useState(operator.displayName ?? "");
  const [resourceId, setResourceId] = useState(operator.resourceId ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const trimmed = displayName.trim();
  const unchanged = trimmed === (operator.displayName ?? "") && resourceId === (operator.resourceId ?? "");

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    setSaving(true);
    try {
      const saved = await apiPatch<OperatorDto>(`/api/operators/${operator.id}`, {
        displayName: trimmed.length > 0 ? trimmed : null,
        resourceId: resourceId.length > 0 ? resourceId : null,
      });
      setMessage({ kind: "ok", text: "Guardado." });
      onSaved(saved);
    } catch (err) {
      setMessage({ kind: "error", text: isApiRequestError(err) ? err.message : "No se pudo guardar." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void save(event)} noValidate className="space-y-4">
      <div className="space-y-1">
        <label htmlFor="staff-display-name" className="text-sm font-medium text-ink">
          Nombre visible
        </label>
        <input
          id="staff-display-name"
          type="text"
          maxLength={DISPLAY_NAME_MAX_LENGTH}
          placeholder={operator.email}
          className={inputClassName}
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
        />
        <p className="text-xs text-ink-muted">Vacío: se muestra el email.</p>
      </div>

      <div className="space-y-1">
        <label htmlFor="staff-resource" className="text-sm font-medium text-ink">
          Agenda (recurso con el que recibe reservas)
        </label>
        <select
          id="staff-resource"
          className={inputClassName}
          value={resourceId}
          onChange={(event) => setResourceId(event.target.value)}
        >
          <option value="">Sin agenda</option>
          {resources.map((resource) => (
            <option key={resource.id} value={resource.id}>
              {resource.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={saving || unchanged}>
          {saving ? "Guardando…" : "Guardar"}
        </Button>
        {message && (
          <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "text-sm text-status-cancelled" : "text-sm text-ink-muted"}>
            {message.text}
          </p>
        )}
      </div>
    </form>
  );
}

const inputClassName =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
