"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isApiRequestError } from "@/lib/api-client";
import { anonymizeCrmUser, CRM_ANONYMIZE_CONFIRMATION, revokeCrmMarketingConsent, revokeCrmWhatsAppConsent } from "@/lib/crm-api";
import { formatCrmDate } from "@/lib/crm-format";
import type { CrmUserProfileDto } from "@/types/crm";

const inputClassName =
  "h-9 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Privacy block of the customer profile (Hito 20f, CRM Fase 2 A3-A4):
 * marketing consent and WhatsApp notices consent (WhatsApp fase 1; shown to
 * both roles; the dashboard can only withdraw them) and, for `TENANT_ADMIN`, the irreversible erasure of personal data
 * behind a typed confirmation. The API enforces both rules again.
 */
export function ClientPrivacy({
  user,
  isAdmin,
  onChange,
}: {
  user: CrmUserProfileDto["user"];
  isAdmin: boolean;
  onChange: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [revokingWhatsApp, setRevokingWhatsApp] = useState(false);
  const [eraseOpen, setEraseOpen] = useState(false);

  async function revoke() {
    setRevoking(true);
    setError(null);
    try {
      await revokeCrmMarketingConsent(user.id);
      onChange();
    } catch (err) {
      setError(isApiRequestError(err) ? err.message : "No se pudo retirar el consentimiento.");
    } finally {
      setRevoking(false);
    }
  }

  async function revokeWhatsApp() {
    setRevokingWhatsApp(true);
    setError(null);
    try {
      await revokeCrmWhatsAppConsent(user.id);
      onChange();
    } catch (err) {
      setError(isApiRequestError(err) ? err.message : "No se pudo dar de baja de WhatsApp.");
    } finally {
      setRevokingWhatsApp(false);
    }
  }

  if (user.anonymizedAt) {
    return (
      <section className="space-y-2" aria-labelledby="client-privacy-title">
        <h2 id="client-privacy-title" className="text-base font-semibold text-ink">
          Privacidad
        </h2>
        <p className="text-sm text-ink-muted">
          Datos personales eliminados el {formatCrmDate(user.anonymizedAt)}. Se conservan sus reservas, sin nombre ni
          contacto, para que las métricas no cambien.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-4" aria-labelledby="client-privacy-title">
      <h2 id="client-privacy-title" className="text-base font-semibold text-ink">
        Privacidad
      </h2>

      <div className="space-y-2 rounded-lg border border-border bg-card p-4">
        <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">Consentimiento de marketing</p>
        {user.marketingConsent ? (
          <>
            <p className="text-sm text-ink">
              Acepta recibir novedades por email desde el {formatCrmDate(user.marketingConsentAt)}.
            </p>
            <Button type="button" variant="outline" size="sm" disabled={revoking} onClick={() => void revoke()}>
              Retirar consentimiento
            </Button>
          </>
        ) : (
          <p className="text-sm text-ink-muted">
            No ha dado su consentimiento. Solo el cliente puede darlo, desde el portal de reservas.
          </p>
        )}
      </div>

      <div className="space-y-2 rounded-lg border border-border bg-card p-4">
        <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">Avisos por WhatsApp</p>
        {user.whatsappConsent ? (
          <>
            <p className="text-sm text-ink">
              Acepta recibir avisos de sus reservas por WhatsApp desde el {formatCrmDate(user.whatsappOptInAt)}.
            </p>
            <Button type="button" variant="outline" size="sm" disabled={revokingWhatsApp} onClick={() => void revokeWhatsApp()}>
              Dar de baja de WhatsApp
            </Button>
          </>
        ) : user.whatsappOptOutAt ? (
          <p className="text-sm text-ink-muted">Se dio de baja el {formatCrmDate(user.whatsappOptOutAt)}. Recibe los avisos solo por email.</p>
        ) : (
          <p className="text-sm text-ink-muted">
            No ha aceptado avisos por WhatsApp. Solo el cliente puede aceptarlos, al reservar.
          </p>
        )}
      </div>

      {isAdmin && (
        <div className="space-y-2 rounded-lg border border-border bg-card p-4">
          <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">Derecho de supresión</p>
          <p className="text-sm text-ink-muted">
            Borra nombre, teléfono, email, notas y etiquetas. Las reservas se conservan sin datos personales. No se
            puede deshacer.
          </p>
          <Button type="button" variant="destructive" size="sm" onClick={() => setEraseOpen(true)}>
            Eliminar datos personales
          </Button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-status-cancelled">
          {error}
        </p>
      )}

      {isAdmin && <EraseDialog open={eraseOpen} onOpenChange={setEraseOpen} userId={user.id} onErased={onChange} />}
    </section>
  );
}

function EraseDialog({
  open,
  onOpenChange,
  userId,
  onErased,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  onErased: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const matches = typed.trim() === CRM_ANONYMIZE_CONFIRMATION;

  function close(next: boolean) {
    if (!next) {
      setTyped("");
      setError(null);
    }
    onOpenChange(next);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!matches) return;
    setBusy(true);
    setError(null);
    try {
      await anonymizeCrmUser(userId, CRM_ANONYMIZE_CONFIRMATION);
      close(false);
      onErased();
    } catch (err) {
      setError(isApiRequestError(err) ? err.message : "No se pudieron eliminar los datos.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Eliminar datos personales</DialogTitle>
          <DialogDescription>
            Se borrarán el nombre, el teléfono, el email, las notas y las etiquetas de este cliente. Sus reservas se
            quedan, sin datos personales. Esta acción no se puede deshacer.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <label htmlFor="erase-confirmation" className="block text-sm text-ink">
            Escribe <strong>{CRM_ANONYMIZE_CONFIRMATION}</strong> para confirmar
          </label>
          <input
            id="erase-confirmation"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            className={inputClassName}
          />
          {error && (
            <p role="alert" className="text-xs text-status-cancelled">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => close(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="destructive" disabled={!matches || busy}>
              Eliminar definitivamente
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
