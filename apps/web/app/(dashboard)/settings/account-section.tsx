"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { apiPost, isApiRequestError } from "@/lib/api-client";

/** Mirrors `apps/api/src/validation/operator.rules.ts#MIN_PASSWORD_LENGTH` (keep in sync by hand). */
const MIN_PASSWORD_LENGTH = 8;

/** The first problem of the form, in the words it shows, or `null`. */
function formError(current: string, next: string, repeat: string): string | null {
  if (current.length === 0) return "Escribe tu contraseña actual.";
  if (next.length < MIN_PASSWORD_LENGTH) return `La nueva contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  if (next === current) return "La nueva contraseña debe ser distinta de la actual.";
  if (next !== repeat) return "Las dos contraseñas nuevas no coinciden.";
  return null;
}

/**
 * "Mi cuenta" card of `/settings` (Hito 26a): any operator changes their own password through
 * `POST /api/auth/password`. The API closes the operator's other sessions and re-issues this one's cookie,
 * so the page keeps working after saving. Passwords live only in component state and are cleared on success.
 */
export function AccountSettingsSection() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSuccess(false);
    const problem = formError(current, next, repeat);
    setError(problem);
    if (problem) return;

    setIsSaving(true);
    try {
      await apiPost<unknown>("/api/auth/password", { currentPassword: current, newPassword: next });
      setCurrent("");
      setNext("");
      setRepeat("");
      setSuccess(true);
    } catch (err) {
      if (isApiRequestError(err) && err.status === 429) {
        setError("Demasiados intentos. Inténtalo de nuevo en unos minutos.");
      } else if (isApiRequestError(err) && err.status === 400) {
        setError(err.message.startsWith("La ") ? err.message : "Revisa los datos e inténtalo de nuevo.");
      } else {
        setError("No se pudo cambiar la contraseña. Inténtalo de nuevo.");
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section aria-labelledby="settings-account-title" className="space-y-4 rounded-lg border border-border bg-card p-4">
      <div>
        <h2 id="settings-account-title" className="text-sm font-semibold text-ink">
          Mi cuenta
        </h2>
        <p className="text-xs text-ink-muted">
          Cambia tu contraseña. Se cerrará tu sesión en el resto de dispositivos; en este seguirás dentro.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-3" noValidate>
        <div className="space-y-1">
          <label htmlFor="account-current-password" className="text-sm font-medium text-ink">
            Contraseña actual
          </label>
          <input
            id="account-current-password"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
            className={inputClassName}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="account-new-password" className="text-sm font-medium text-ink">
              Nueva contraseña
            </label>
            <input
              id="account-new-password"
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(event) => setNext(event.target.value)}
              className={inputClassName}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="account-repeat-password" className="text-sm font-medium text-ink">
              Repite la nueva contraseña
            </label>
            <input
              id="account-repeat-password"
              type="password"
              autoComplete="new-password"
              value={repeat}
              onChange={(event) => setRepeat(event.target.value)}
              className={inputClassName}
            />
          </div>
        </div>

        {error ? (
          <p role="alert" className="text-sm text-status-cancelled">
            {error}
          </p>
        ) : null}
        {success ? (
          <p role="status" className="text-sm text-ink-muted">
            Contraseña cambiada.
          </p>
        ) : null}

        <Button type="submit" disabled={isSaving}>
          {isSaving ? "Guardando…" : "Cambiar contraseña"}
        </Button>
      </form>
    </section>
  );
}

const inputClassName =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";
