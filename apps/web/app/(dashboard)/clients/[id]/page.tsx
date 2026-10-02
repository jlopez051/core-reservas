"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { createAppColumnHelper, DataTable } from "@/components/ui/data-table";
import { InitialsAvatar } from "@/components/dashboard/initials-avatar";
import { SegmentBadge } from "@/components/dashboard/segment-badge";
import { useCan } from "@/hooks/use-can";
import { apiGet } from "@/lib/api-client";
import { BOOKING_STATUS_BADGE_CLASSNAMES, BOOKING_STATUS_LABELS } from "@/lib/booking-lookups";
import { fetchCrmTags, fetchCrmUserProfile } from "@/lib/crm-api";
import { CRM_SEGMENT_DESCRIPTIONS, formatCrmDate, formatCrmDateTime, formatVisitFrequency } from "@/lib/crm-format";
import { formatCurrencyAmount, formatRatePercent } from "@/lib/finanzas-format";
import { cn } from "@/lib/utils";
import type { CrmBookingHistoryEntry, CrmTag, CrmUserProfileDto } from "@/types/crm";
import type { ResourceDto } from "@/types/resource";
import type { ServiceDto } from "@/types/service";
import { BookingFormDialog } from "../../booking-form-dialog";
import { ClientFormDialog } from "../client-form-dialog";
import { ClientCommunications } from "./client-communications";
import { ClientNotes } from "./client-notes";
import { ClientPrivacy } from "./client-privacy";
import { ClientTags } from "./client-tags";
import { TagCatalogDialog } from "./tag-catalog-dialog";

/**
 * `/clients/[id]` — CRM profile of one `User` (Hito 20,
 * `docs/hitos/20a_crm_propuesta_alcance.md` §2.1): contact data, segment,
 * KPIs derived server-side from its bookings (`GET /api/crm/users/:id`),
 * booking history, "Editar" and "Nueva reserva" (client preselected).
 * Parte B adds tags (assign: both roles; catalog: admin) and internal notes.
 * Hito 20f adds the "Poco fiable" flag, no-shows, the communication log,
 * marketing consent and the RGPD erasure; an erased customer's profile is
 * read-only (no edit, tags, notes or new bookings).
 * A customer of another tenant returns `404`, shown as "no encontrado".
 */

const historyColumnHelper = createAppColumnHelper<CrmBookingHistoryEntry>();

export default function ClientProfilePage() {
  const { id } = useParams<{ id: string }>();
  const [profile, setProfile] = useState<CrmUserProfileDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [resources, setResources] = useState<ResourceDto[]>([]);
  const [services, setServices] = useState<ServiceDto[]>([]);
  const [today] = useState(() => new Date());
  const [catalog, setCatalog] = useState<CrmTag[]>([]);
  const [catalogKey, setCatalogKey] = useState(0);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const isAdmin = useCan("TENANT_ADMIN");

  useEffect(() => {
    let cancelled = false;
    fetchCrmTags()
      .then((result) => {
        if (!cancelled) setCatalog(result);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [catalogKey]);

  /** Refetches profile and catalog (tag counts change on assign/remove). */
  const refreshAll = () => {
    setReloadKey((k) => k + 1);
    setCatalogKey((k) => k + 1);
  };

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await fetchCrmUserProfile(id);
        if (!cancelled) {
          setProfile(data);
          setLoadError(null);
        }
      } catch {
        if (!cancelled) setLoadError("No se encontró el cliente o no se pudo cargar su ficha.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  // Resources/services are only needed for "Nueva reserva": fetched when the
  // dialog opens, not on every profile view.
  useEffect(() => {
    if (!bookingOpen) return;
    let cancelled = false;
    async function load() {
      try {
        const [r, s] = await Promise.all([apiGet<ResourceDto[]>("/api/resources"), apiGet<ServiceDto[]>("/api/services")]);
        if (!cancelled) {
          setResources(r);
          setServices(s);
        }
      } catch {
        // The dialog's own submit surfaces API errors; empty selects are the fallback.
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [bookingOpen]);

  const currencyCode = profile?.currencyCode ?? "EUR";
  const history = useMemo(() => profile?.bookings ?? [], [profile]);
  const dialogUsers = useMemo(() => (profile ? [profile.user] : []), [profile]);

  const historyColumns = useMemo(
    () => [
      historyColumnHelper.accessor("startTime", {
        header: "Fecha",
        cell: (info) => <span className="tabular-nums">{formatCrmDateTime(info.getValue())}</span>,
      }),
      historyColumnHelper.accessor("serviceName", { header: "Servicio" }),
      historyColumnHelper.accessor("resourceName", { header: "Recurso" }),
      historyColumnHelper.accessor("status", {
        header: "Estado",
        cell: (info) => (
          <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", BOOKING_STATUS_BADGE_CLASSNAMES[info.getValue()])}>
            {BOOKING_STATUS_LABELS[info.getValue()]}
          </span>
        ),
      }),
      historyColumnHelper.accessor("price", {
        header: "Importe",
        cell: (info) => <span className="tabular-nums">{formatCurrencyAmount(info.getValue(), currencyCode)}</span>,
      }),
      historyColumnHelper.accessor("contactName", {
        header: "Nombre en la reserva",
        cell: (info) => {
          const name = info.getValue();
          return name && name !== profile?.user.name ? name : <span className="text-ink-muted">—</span>;
        },
      }),
    ],
    [currencyCode, profile?.user.name],
  );

  if (isLoading && !profile) {
    return <p className="text-sm text-ink-muted">Cargando…</p>;
  }

  if (!profile) {
    return (
      <div className="space-y-3">
        <BackLink />
        <p role="alert" className="text-sm text-status-cancelled">
          {loadError}
        </p>
      </div>
    );
  }

  const { user, stats, segment } = profile;
  const erased = user.anonymizedAt !== null;

  return (
    <div className="space-y-6">
      <BackLink />

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <InitialsAvatar name={user.name} className="size-14 text-base" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold text-ink">{user.name}</h1>
              <SegmentBadge segment={segment} />
              {stats.unreliable && (
                <span
                  className="rounded-full bg-status-no-show px-2 py-0.5 text-xs font-medium text-status-no-show-foreground"
                  title="Dos o más reservas sin presentarse en los últimos 12 meses."
                >
                  Poco fiable
                </span>
              )}
              {erased && (
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-ink-muted">Datos eliminados</span>
              )}
            </div>
            <p className="text-sm text-ink-muted">
              {!erased && (
                <>
                  {user.phoneNumber}
                  {user.email && <> · {user.email}</>}
                  {" · "}
                </>
              )}
              Cliente desde {formatCrmDate(user.createdAt)}
            </p>
            <p className="text-xs text-ink-muted">{CRM_SEGMENT_DESCRIPTIONS[segment]}</p>
            {!erased && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <ClientTags userId={user.id} assigned={profile.tags} catalog={catalog} onChange={refreshAll} />
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setCatalogOpen(true)}
                    className="rounded-sm text-xs text-ink-muted underline-offset-2 outline-none hover:text-ink hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Gestionar etiquetas
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        {!erased && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              Editar
            </Button>
            <Button onClick={() => setBookingOpen(true)}>Nueva reserva</Button>
          </div>
        )}
      </header>

      <section aria-label="Indicadores del cliente" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Gasto total" value={formatCurrencyAmount(stats.totalSpent, currencyCode)} hint={`${stats.visitCount} ${stats.visitCount === 1 ? "visita" : "visitas"}`} />
        <Kpi
          label="Ticket medio"
          value={stats.averageTicket === null ? "—" : formatCurrencyAmount(stats.averageTicket, currencyCode)}
        />
        <Kpi
          label="Frecuencia"
          value={formatVisitFrequency(stats.averageDaysBetweenVisits)}
          hint={stats.firstVisitAt ? `primera visita ${formatCrmDate(stats.firstVisitAt)}` : undefined}
        />
        <Kpi
          label="Próxima reserva"
          value={stats.nextBookingAt ? formatCrmDate(stats.nextBookingAt) : "Ninguna"}
        />
        <Kpi
          label="No presentado"
          value={stats.noShowRate === null ? "—" : formatRatePercent(stats.noShowRate)}
          hint={`${stats.noShowCountLast12Months} en los últimos 12 meses`}
        />
        <Kpi
          label="Última visita"
          value={formatCrmDate(stats.lastVisitAt)}
          hint={stats.lastVisitAt ? `hace ${stats.daysInactive} ${stats.daysInactive === 1 ? "día" : "días"}` : undefined}
        />
        <Kpi
          label="Cancelaciones"
          value={stats.cancellationRate === null ? "—" : formatRatePercent(stats.cancellationRate)}
          hint={`${stats.bookingCounts.CANCELLED} de ${stats.bookingCounts.total} reservas`}
        />
        <Kpi
          label="Favoritos"
          value={stats.topService?.name ?? "—"}
          hint={stats.topResource ? `con ${stats.topResource.name}` : undefined}
        />
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="min-w-0 space-y-3 xl:col-span-2">
          <h2 className="text-base font-semibold text-ink">Historial de reservas</h2>
          <DataTable
            columns={historyColumns}
            data={history}
            emptyMessage="Este cliente todavía no tiene reservas."
            caption="Historial de reservas"
          />
        </section>
        {erased ? (
          <ClientPrivacy user={user} isAdmin={isAdmin} onChange={refreshAll} />
        ) : (
          <ClientNotes userId={user.id} notes={profile.notes} onChange={() => setReloadKey((k) => k + 1)} />
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <ClientCommunications communications={profile.communications} />
        </div>
        {!erased && <ClientPrivacy user={user} isAdmin={isAdmin} onChange={refreshAll} />}
      </div>

      <ClientFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        user={user}
        onSaved={() => setReloadKey((k) => k + 1)}
      />
      {isAdmin && (
        <TagCatalogDialog open={catalogOpen} onOpenChange={setCatalogOpen} catalog={catalog} onChange={refreshAll} />
      )}
      <BookingFormDialog
        open={bookingOpen}
        onOpenChange={setBookingOpen}
        users={dialogUsers}
        resources={resources}
        services={services}
        defaultDate={today}
        defaultUserId={user.id}
        onSaved={() => setReloadKey((k) => k + 1)}
      />
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/clients" className="text-sm text-ink-muted outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring">
      ← Clientes
    </Link>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-card p-4">
      <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">{label}</p>
      <p className="mt-1 truncate text-lg font-semibold text-ink tabular-nums" title={value}>
        {value}
      </p>
      {hint && <p className="mt-0.5 truncate text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}
