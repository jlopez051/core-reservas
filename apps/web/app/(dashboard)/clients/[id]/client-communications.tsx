import {
  CRM_COMMUNICATION_CHANNEL_LABELS,
  CRM_COMMUNICATION_KIND_LABELS,
  CRM_COMMUNICATION_STATUS_LABELS,
  CRM_COMMUNICATION_STATUS_TONE,
  formatCrmDateTime,
} from "@/lib/crm-format";
import { cn } from "@/lib/utils";
import type { CrmCommunication } from "@/types/crm";

/**
 * Notices sent to the customer about their bookings (Hito 20f, CRM Fase 2 A2),
 * by email or WhatsApp (WhatsApp fase 1), newest first. The API never returns
 * the body, the address or the number, only what was sent, by which channel,
 * when, and whether the provider accepted it.
 */
export function ClientCommunications({ communications }: { communications: CrmCommunication[] }) {
  return (
    <section className="min-w-0 space-y-3" aria-labelledby="client-communications-title">
      <div>
        <h2 id="client-communications-title" className="text-base font-semibold text-ink">
          Comunicaciones
        </h2>
        <p className="text-xs text-ink-muted">Avisos automáticos enviados sobre sus reservas, por email o WhatsApp.</p>
      </div>
      {communications.length === 0 ? (
        <p className="text-sm text-ink-muted">Todavía no se le ha enviado ningún aviso.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {communications.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{CRM_COMMUNICATION_KIND_LABELS[c.kind]}</p>
                <p className="text-xs text-ink-muted tabular-nums">
                  {CRM_COMMUNICATION_CHANNEL_LABELS[c.channel]} · {formatCrmDateTime(c.createdAt)}
                </p>
              </div>
              <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", CRM_COMMUNICATION_STATUS_TONE[c.status])}>
                {CRM_COMMUNICATION_STATUS_LABELS[c.status]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
