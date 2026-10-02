"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { getInitials } from "@/components/dashboard/initials-avatar";
import { EntityHeader, TabNav } from "@/components/dashboard/primitives";
import { SegmentBadge } from "@/components/dashboard/segment-badge";
import { useCan } from "@/hooks/use-can";
import { apiGet } from "@/lib/api-client";
import { fetchCrmTags, fetchCrmUserProfile } from "@/lib/crm-api";
import { CRM_SEGMENT_DESCRIPTIONS, formatCrmDate } from "@/lib/crm-format";
import type { CrmTag, CrmUserProfileDto } from "@/types/crm";
import type { ResourceDto } from "@/types/resource";
import type { ServiceDto } from "@/types/service";
import { BookingFormDialog } from "../../booking-form-dialog";
import { ClientFormDialog } from "../client-form-dialog";
import { ClientAnalysisTab } from "./client-analysis-tab";
import { ClientCommunications } from "./client-communications";
import { ClientHistoryTab } from "./client-history-tab";
import { ClientNotes } from "./client-notes";
import { ClientPrivacy } from "./client-privacy";
import { ClientSummaryTab } from "./client-summary-tab";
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
 *
 * Hito 20g (`docs/hitos/20g_ficha_cliente_analitica_propuesta.md`): the
 * profile is split into four tabs driven by `?tab=` (shareable, reloadable):
 * Resumen, Análisis, Historial, Notas y privacidad. Laid out with the shared
 * primitives of Hito 21a §6 (`components/dashboard/primitives/`).
 */

const CLIENT_TABS = ["resumen", "analisis", "historial", "notas"] as const;
type ClientTab = (typeof CLIENT_TABS)[number];

function parseClientTab(value: string | null): ClientTab {
  return (CLIENT_TABS as readonly string[]).includes(value ?? "") ? (value as ClientTab) : "resumen";
}

export default function ClientProfilePage() {
  const { id } = useParams<{ id: string }>();
  const tab = parseClientTab(useSearchParams().get("tab"));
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

  const dialogUsers = useMemo(() => (profile ? [profile.user] : []), [profile]);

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
  const base = `/clients/${encodeURIComponent(user.id)}`;
  const meta = [
    ...(erased ? [] : [user.phoneNumber, ...(user.email ? [user.email] : [])]),
    `Cliente desde ${formatCrmDate(user.createdAt)}`,
  ];

  return (
    <div className="space-y-6">
      <BackLink />

      <EntityHeader
        name={user.name}
        initials={getInitials(user.name)}
        meta={meta}
        status={
          <>
            <SegmentBadge segment={segment} />
            {stats.unreliable && (
              <span
                className="rounded-full bg-status-no-show px-2 py-0.5 text-xs font-medium text-status-no-show-foreground"
                title="Dos o más reservas sin presentarse en los últimos 12 meses."
              >
                Poco fiable
              </span>
            )}
            {erased && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-ink-muted">Datos eliminados</span>}
          </>
        }
        actions={
          erased ? undefined : (
            <>
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                Editar
              </Button>
              <Button onClick={() => setBookingOpen(true)}>Nueva reserva</Button>
            </>
          )
        }
      >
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
      </EntityHeader>

      <TabNav
        label="Secciones de la ficha"
        items={[
          { href: `${base}?tab=resumen`, label: "Resumen" },
          { href: `${base}?tab=analisis`, label: "Análisis" },
          { href: `${base}?tab=historial`, label: "Historial", count: stats.bookingCounts.total },
          { href: `${base}?tab=notas`, label: "Notas y privacidad", count: profile.notes.length },
        ]}
      />

      {tab === "resumen" && <ClientSummaryTab profile={profile} />}
      {tab === "analisis" && <ClientAnalysisTab profile={profile} />}
      {tab === "historial" && <ClientHistoryTab profile={profile} />}
      {tab === "notas" && (
        <div className="grid grid-cols-1 gap-8 xl:grid-cols-3">
          <div className="min-w-0 space-y-8 xl:col-span-2">
            {!erased && <ClientNotes userId={user.id} notes={profile.notes} onChange={() => setReloadKey((k) => k + 1)} />}
            <ClientCommunications communications={profile.communications} />
          </div>
          <ClientPrivacy user={user} isAdmin={isAdmin} onChange={refreshAll} />
        </div>
      )}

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
