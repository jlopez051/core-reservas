"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { isApiRequestError } from "@/lib/api-client";
import { addCrmNote, deleteCrmNote } from "@/lib/crm-api";
import { formatCrmDateTime } from "@/lib/crm-format";
import { useSession } from "@/lib/session-context";
import type { CrmNote } from "@/types/crm";

/** Mirrors `NOTE_BODY_MAX_LENGTH` in `apps/api/src/validation/crm-records.rules.ts`. */
const NOTE_MAX_LENGTH = 2000;

/**
 * Internal notes on a customer (Hito 20, parte B). Never visible to the end
 * customer. Both roles write; "Borrar" shows only for the author or a
 * `TENANT_ADMIN`, the same rule `crm.service.ts#deleteNote` enforces.
 */
export function ClientNotes({ userId, notes, onChange }: { userId: string; notes: CrmNote[]; onChange: () => void }) {
  const { operatorId, role } = useSession();
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (draft.trim().length === 0) return;
    setSaving(true);
    setError(null);
    try {
      await addCrmNote(userId, draft);
      setDraft("");
      onChange();
    } catch (err) {
      setError(isApiRequestError(err) ? err.message : "No se pudo guardar la nota.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(noteId: string) {
    setError(null);
    try {
      await deleteCrmNote(noteId);
      onChange();
    } catch (err) {
      setError(isApiRequestError(err) ? err.message : "No se pudo borrar la nota.");
    }
  }

  return (
    <section className="space-y-3" aria-labelledby="client-notes-title">
      <div>
        <h2 id="client-notes-title" className="text-base font-semibold text-ink">
          Notas internas
        </h2>
        <p className="text-xs text-ink-muted">Solo las ve tu equipo, nunca el cliente.</p>
      </div>
      <form onSubmit={submit} className="space-y-2">
        <label htmlFor="client-note" className="sr-only">
          Nueva nota
        </label>
        <textarea
          id="client-note"
          rows={3}
          maxLength={NOTE_MAX_LENGTH}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ej.: prefiere citas por la tarde"
          className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-ink-muted tabular-nums">
            {draft.length}/{NOTE_MAX_LENGTH}
          </span>
          <Button type="submit" size="sm" disabled={saving || draft.trim().length === 0}>
            {saving ? "Guardando…" : "Añadir nota"}
          </Button>
        </div>
      </form>
      {error && (
        <p role="alert" className="text-sm text-status-cancelled">
          {error}
        </p>
      )}
      {notes.length === 0 ? (
        <p className="text-sm text-ink-muted">Todavía no hay notas.</p>
      ) : (
        <ul className="space-y-2">
          {notes.map((note) => (
            <li key={note.id} className="rounded-lg border border-border bg-card p-3">
              <p className="text-sm whitespace-pre-wrap text-ink">{note.body}</p>
              <div className="mt-2 flex items-center justify-between gap-2 text-xs text-ink-muted">
                <span>
                  {note.operatorEmail} · {formatCrmDateTime(note.createdAt)}
                </span>
                {(role === "TENANT_ADMIN" || note.operatorId === operatorId) && (
                  <Button variant="ghost" size="sm" onClick={() => void remove(note.id)}>
                    Borrar
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
