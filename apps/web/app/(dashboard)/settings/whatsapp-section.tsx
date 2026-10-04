"use client";

import { useEffect, useState } from "react";
import type { TenantWhatsAppSettingsDto } from "@core-reservas/types";
import { Button } from "@/components/ui/button";
import { apiGet, apiPatch } from "@/lib/api-client";

const COUNTRY_CODE_PATTERN = /^[1-9]\d{0,2}$/;

/**
 * "Avisos por WhatsApp" card of `/settings` (WhatsApp fase 1, PR 3). `TENANT_ADMIN` only: the parent renders it only
 * for admins. The admin turns the notices on or off and sets the calling code used for customer phones typed without
 * one. The sending number is connected by the platform, never here: until it is, the switch stays off. Customers
 * still have to tick the consent box in the booking page; email keeps going out either way.
 */
export function WhatsAppSettingsSection({ tenantId }: { tenantId: string }) {
  const [settings, setSettings] = useState<TenantWhatsAppSettingsDto | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [countryCode, setCountryCode] = useState("34");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await apiGet<TenantWhatsAppSettingsDto>(`/api/tenants/${tenantId}/whatsapp`);
        if (cancelled) return;
        setSettings(data);
        setEnabled(data.enabled);
        if (data.countryCode) setCountryCode(data.countryCode);
      } catch {
        if (!cancelled) setLoadError("No se pudieron cargar los ajustes de WhatsApp.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [tenantId]);

  const trimmedCode = countryCode.trim().replace(/^\+/, "");
  const codeValid = COUNTRY_CODE_PATTERN.test(trimmedCode);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaveSuccess(false);
    setSaveError(null);
    if (!codeValid) {
      setSaveError("Escribe el prefijo del país solo con números, por ejemplo 34.");
      return;
    }
    setIsSaving(true);
    try {
      const saved = await apiPatch<TenantWhatsAppSettingsDto>(`/api/tenants/${tenantId}/whatsapp`, {
        enabled,
        countryCode: trimmedCode,
      });
      setSettings(saved);
      setEnabled(saved.enabled);
      setSaveSuccess(true);
    } catch {
      setSaveError("No se pudieron guardar los ajustes de WhatsApp.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section id="whatsapp" aria-labelledby="settings-whatsapp-title" className="scroll-mt-6 space-y-4 rounded-lg border border-border bg-card p-4">
      <div>
        <h2 id="settings-whatsapp-title" className="text-sm font-semibold text-ink">
          Avisos por WhatsApp
        </h2>
        <p className="text-xs text-ink-muted">
          Tus clientes reciben por WhatsApp los mismos avisos que por email (confirmación, cambios, cancelación y
          recordatorio), solo si lo aceptan al reservar. El email se sigue enviando igual.
        </p>
      </div>

      {loadError ? (
        <p role="alert" className="text-sm text-status-cancelled">
          {loadError}
        </p>
      ) : settings === null ? (
        <p className="text-sm text-ink-muted">Cargando…</p>
      ) : (
        <form onSubmit={save} noValidate className="space-y-4">
          {!settings.numberConnected ? (
            <p className="rounded-md bg-muted px-3 py-2 text-sm text-ink-muted">
              Tu número de WhatsApp aún no está conectado. Pide a la plataforma que lo conecte para poder activar los
              avisos.
            </p>
          ) : !settings.platformReady ? (
            <p className="rounded-md bg-muted px-3 py-2 text-sm text-ink-muted">
              Tu número está conectado, pero el envío por WhatsApp aún no está activo en la plataforma. Mientras tanto,
              los avisos salen solo por email.
            </p>
          ) : null}

          <label htmlFor="settings-whatsapp-enabled" className="flex items-start gap-3 text-sm text-ink">
            <input
              id="settings-whatsapp-enabled"
              type="checkbox"
              className="mt-0.5 size-4 accent-primary"
              checked={enabled}
              disabled={!settings.numberConnected}
              onChange={(e) => setEnabled(e.target.checked)}
            />
            <span>Enviar avisos de reserva por WhatsApp</span>
          </label>

          <div className="max-w-40 space-y-1">
            <label htmlFor="settings-whatsapp-country" className="text-sm font-medium text-ink">
              Prefijo del país
            </label>
            <div className="flex items-center gap-1">
              <span className="text-sm text-ink-muted">+</span>
              <input
                id="settings-whatsapp-country"
                inputMode="numeric"
                maxLength={4}
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className={inputClassName}
                aria-describedby="settings-whatsapp-country-help"
              />
            </div>
            <p id="settings-whatsapp-country-help" className="text-xs text-ink-muted">
              Se usa cuando el cliente escribe su móvil sin prefijo.
            </p>
          </div>

          {saveError ? (
            <p role="alert" className="text-xs text-status-cancelled">
              {saveError}
            </p>
          ) : null}
          {saveSuccess ? (
            <p role="status" className="tactile-success text-sm text-status-confirmed-foreground">
              Ajustes de WhatsApp guardados.
            </p>
          ) : null}

          <Button type="submit" disabled={isSaving}>
            {isSaving ? "Guardando…" : "Guardar ajustes de WhatsApp"}
          </Button>
        </form>
      )}
    </section>
  );
}

const inputClassName =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";
