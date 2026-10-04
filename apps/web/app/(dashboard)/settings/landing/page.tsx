"use client";

import { ImageUploadButton } from "@/components/dashboard/image-upload-button";
import { useEffect, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import {
  LANDING_FONT_PAIRS,
  LANDING_HERO_PRIMARY_ACTIONS,
  LANDING_HERO_SECONDARY_ACTIONS,
  LANDING_HERO_VARIANTS,
  LANDING_SERVICES_LAYOUTS,
  LANDING_SOCIAL_NETWORKS,
  LANDING_TEAM_LAYOUTS,
  type LandingConfig,
  type LandingFontPair,
  type LandingHeroPrimaryAction,
  type LandingHeroSecondaryAction,
  type LandingHeroVariant,
  type LandingSectionTone,
  type LandingServicesLayout,
  type LandingSocialNetwork,
  type LandingTeamLayout,
} from "@core-reservas/types";
import { allPairFontsClassName, fontPairSampleStyle, fontPairRoot } from "@/app/fonts/pair-fonts";
import { Button } from "@/components/ui/button";
import { LandingPage } from "@/components/public/landing/landing-page";
import { useCan } from "@/hooks/use-can";
import { apiGet, apiPatch, isApiRequestError } from "@/lib/api-client";
import { parseBusinessHours } from "@/lib/calendar-range";
import {
  describeLandingSaveError,
  fromDraft,
  isRequiredSection,
  LANDING_DRAFT_LIMITS as LIMITS,
  looksLikeHttpsUrl,
  moveSection,
  normalizePageSlugInput,
  pageSlugFromTitle,
  SECTION_LABELS,
  toDraft,
  type LandingDraft,
} from "@/lib/landing-draft";
import { defaultSectionTitle } from "@/lib/landing-wording";
import { parseMood } from "@/lib/mood";
import { copy } from "@/lib/public-copy";
import { PORTAL_PAGE_HEX } from "@/lib/public-theme";
import { buildThemedRootStyle, parseTenantTheme } from "@/lib/tenant-theme";
import { useSession } from "@/lib/session-context";
import { cn } from "@/lib/utils";
import type { ResourceDto } from "@/types/resource";
import type { ServiceDto } from "@/types/service";

/**
 * `/settings/landing` — editor of the tenant's public landing page (Hito 20d,
 * `docs/hitos/20d_landing_negocio_spec.md` §6). `TENANT_ADMIN` only: both
 * `GET`/`PATCH /api/tenants/:id/landing` are `authorize("TENANT_ADMIN")`, so a
 * `TENANT_STAFF` gets an explanatory note instead of a form (`useCan` is UX
 * only; the API is the real enforcement).
 *
 * Live preview: the REAL `components/public/landing/landing-page.tsx`
 * rendered with the draft (`preview` mode: no JSON-LD, no fixed bar, `inert`
 * so its links cannot be followed from inside the dashboard). It inherits the
 * dashboard shell's `data-mood` and brand variables, which are the same
 * tenant's Mood and colours the public page uses. Its data comes from the
 * dashboard's own endpoints (active services/resources), never the public
 * ones. Published landings are also reachable with "Ver página".
 *
 * Route already protected by `proxy.ts` (`/settings/:path*`).
 */

/** The fields of `GET /api/tenants/:id` the preview needs (the endpoint returns the whole `Tenant`). */
interface EditorTenant {
  slug: string;
  name: string;
  logoUrl: string | null;
  coverImageUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  timezone: string;
  businessHours: unknown;
  configJson: unknown;
}

type PreviewTenant = ComponentProps<typeof LandingPage>["tenant"];

const inputClassName =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";

/** Hito 24b: the closed design choices, in plain words (no font or layout jargon). */
const FONT_PAIR_LABELS: Record<LandingFontPair, string> = {
  mood: "La del estilo",
  clasica: "Clásica",
  calida: "Cálida",
  moderna: "Moderna",
  solida: "Sólida",
  contraste: "Contraste",
};
const HERO_LABELS: Record<LandingHeroVariant, string> = {
  mood: "La del estilo",
  split: "Texto y foto, lado a lado",
  masthead: "Nombre centrado y foto debajo",
  cover: "Foto a pantalla completa con el texto encima",
  collage: "Texto y tres fotos (portada y galería)",
};
const SERVICES_LAYOUT_LABELS: Record<LandingServicesLayout, string> = {
  mood: "La del estilo",
  table: "Lista con el precio a la derecha",
  menu: "Carta en dos columnas",
  cards: "Tarjetas con foto",
};
const TEAM_LAYOUT_LABELS: Record<LandingTeamLayout, string> = {
  mood: "La del estilo",
  portraits: "Retratos grandes",
  row: "Fila compacta con nombre y cargo",
};
const TONE_LABELS: Record<LandingSectionTone, string> = {
  plain: "Fondo normal",
  tint: "Fondo con tu color, suave",
  inverse: "Fondo oscuro de tu color",
};

const HERO_PRIMARY_LABELS: Record<LandingHeroPrimaryAction, string> = {
  book: "Reservar",
  whatsapp: "Escribir por WhatsApp",
  call: "Llamar",
};
const HERO_SECONDARY_LABELS: Record<LandingHeroSecondaryAction, string> = {
  services: "Ver servicios",
  book: "Reservar",
  whatsapp: "Escribir por WhatsApp",
  call: "Llamar",
  none: "Ninguno",
};

const SOCIAL_LABELS: Record<LandingSocialNetwork, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  web: "Web",
};

/** What `/api/services` and `/api/products` send that the preview needs. `description`/`imageUrl` exist since
 * Hito 23a; optional here so an older API still type-checks (missing = `null`). */
type EditorService = ServiceDto & { description?: string | null; imageUrl?: string | null };
interface EditorProduct {
  id: string;
  name: string;
  description: string | null;
  price: string;
  imageUrl: string | null;
  isActive: boolean;
}

export default function LandingEditorPage() {
  const { tenantId } = useSession();
  const isAdmin = useCan("TENANT_ADMIN");

  const [tenant, setTenant] = useState<EditorTenant | null>(null);
  const [services, setServices] = useState<EditorService[] | null>(null);
  const [products, setProducts] = useState<EditorProduct[] | null>(null);
  const [resources, setResources] = useState<ResourceDto[] | null>(null);
  const [draft, setDraft] = useState<LandingDraft | null>(null);
  const [savedEnabled, setSavedEnabled] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  // Same fetch-on-mount shape as `/settings` (no `setState` before an `await`, `cancelled` guard).
  useEffect(() => {
    if (!isAdmin) {
      return;
    }
    let cancelled = false;
    async function load() {
      try {
        const [tenantData, landing, serviceList, resourceList, productList] = await Promise.all([
          apiGet<EditorTenant>(`/api/tenants/${tenantId}`),
          apiGet<LandingConfig>(`/api/tenants/${tenantId}/landing`),
          apiGet<ServiceDto[]>("/api/services").catch(() => null),
          apiGet<ResourceDto[]>("/api/resources").catch(() => null),
          apiGet<EditorProduct[]>("/api/products").catch(() => null),
        ]);
        if (cancelled) return;
        setTenant(tenantData);
        setDraft(toDraft(landing));
        setSavedEnabled(landing.enabled);
        setServices(serviceList);
        setResources(resourceList);
        setProducts(productList);
      } catch {
        if (!cancelled) setLoadError("No se pudo cargar la página de tu negocio.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [tenantId, isAdmin]);

  const previewTenant = useMemo<PreviewTenant | null>(
    () =>
      tenant
        ? {
            slug: tenant.slug,
            name: tenant.name,
            logoUrl: tenant.logoUrl,
            coverImageUrl: tenant.coverImageUrl,
            primaryColor: tenant.primaryColor,
            secondaryColor: tenant.secondaryColor,
            timezone: tenant.timezone,
            businessHours: parseBusinessHours(tenant.businessHours),
            mood: parseMood(tenant.configJson),
            landing: null,
            // The preview only needs the footer link, not the legal data itself.
            legal: { legalName: null, taxId: null, address: null, contactEmail: null },
            siteBackground: parseTenantTheme(tenant.configJson).siteBackground,
            // Closures are edited in Ajustes; the preview shows the page without their automatic notice.
            closures: [],
            whatsappNotices: false,
          }
        : null,
    [tenant],
  );
  // Hito 21f: the public pages may have their own background, so the preview re-applies the site palette
  // over the dashboard shell's (same call as `app/(public)/[slug]/layout.tsx`).
  const previewStyle = useMemo(
    () =>
      previewTenant
        ? buildThemedRootStyle(previewTenant.primaryColor, previewTenant.siteBackground, PORTAL_PAGE_HEX, "muted").style
        : undefined,
    [previewTenant],
  );

  const previewLanding = useMemo(() => (draft ? fromDraft(draft) : null), [draft]);
  const previewFonts = fontPairRoot(draft?.design.fontPair ?? "mood");
  const activeServices = useMemo(() => (services ?? []).filter((service) => service.isActive), [services]);
  const activeResources = useMemo(() => (resources ?? []).filter((resource) => resource.isActive), [resources]);

  if (!isAdmin) {
    return (
      <div className="max-w-2xl space-y-2">
        <h1 className="text-lg font-semibold text-ink">Página del negocio</h1>
        <p className="text-sm text-ink-muted">Solo un Administrador puede editar la página pública del negocio.</p>
      </div>
    );
  }

  function update(patch: Partial<LandingDraft>) {
    setDraft((current) => (current ? { ...current, ...patch } : current));
    setSavedAt(null);
  }

  async function save() {
    if (!draft) return;
    setSaving(true);
    setSaveError(null);
    try {
      const stored = await apiPatch<LandingConfig>(`/api/tenants/${tenantId}/landing`, fromDraft(draft));
      setDraft(toDraft(stored));
      setSavedEnabled(stored.enabled);
      setSavedAt(Date.now());
    } catch (err) {
      setSaveError(
        isApiRequestError(err) && err.code === "VALIDATION_ERROR"
          ? describeLandingSaveError(err.message)
          : "No se pudieron guardar los cambios. Inténtalo de nuevo.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-ink">Página del negocio</h1>
          <p className="max-w-2xl text-sm text-ink-muted">
            La página que ven tus clientes en tu enlace público. Cada servicio lleva directamente a reservarlo.
            Mientras no la publiques, tu enlace sigue abriendo el formulario de reserva.
          </p>
        </div>
        {tenant && savedEnabled ? (
          <a
            href={`/${tenant.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-medium text-ink underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Ver página publicada
          </a>
        ) : null}
      </div>

      {loadError ? (
        <p role="alert" className="text-sm text-status-cancelled">
          {loadError}
        </p>
      ) : null}

      {!draft || !previewTenant || !previewLanding ? (
        loadError ? null : <p className="text-sm text-ink-muted">Cargando…</p>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start">
          <form
            noValidate
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <Card title="Publicación">
              <label className="flex items-center gap-3 text-sm text-ink">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={draft.enabled}
                  onChange={(event) => update({ enabled: event.target.checked })}
                />
                Publicar la página en mi enlace público
              </label>
              <p className="text-xs text-ink-muted">
                {draft.enabled
                  ? "Al guardar, tu enlace mostrará esta página. El formulario de reserva sigue en tu enlace + /reservar."
                  : "Al guardar, tu enlace seguirá abriendo directamente el formulario de reserva."}
              </p>
            </Card>

            <Card title="Orden de las secciones">
              <p className="text-xs text-ink-muted">
                La cabecera va siempre arriba. Servicios y Horario no se pueden ocultar. Una sección sin contenido no se
                muestra.
              </p>
              <ol className="divide-y divide-border rounded-md border border-border">
                {draft.sections.map((section, index) => {
                  const required = isRequiredSection(section.id);
                  return (
                    <li key={section.id} className="flex items-center gap-3 px-3 py-2">
                      <label className="flex flex-1 items-center gap-2 text-sm text-ink">
                        <input
                          type="checkbox"
                          className="size-4"
                          checked={section.visible}
                          disabled={required}
                          onChange={(event) =>
                            update({
                              sections: draft.sections.map((s) =>
                                s.id === section.id ? { ...s, visible: event.target.checked } : s,
                              ),
                            })
                          }
                        />
                        {SECTION_LABELS[section.id]}
                        {required ? <span className="text-xs text-ink-muted">(siempre visible)</span> : null}
                      </label>
                      <select
                        aria-label={`Fondo de ${SECTION_LABELS[section.id]}`}
                        className="rounded-md border border-input bg-background px-2 py-1 text-xs text-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        value={draft.design.sectionTones[section.id] ?? "plain"}
                        onChange={(event) =>
                          update({
                            design: {
                              ...draft.design,
                              sectionTones: { ...draft.design.sectionTones, [section.id]: event.target.value as LandingSectionTone },
                            },
                          })
                        }
                      >
                        {(Object.keys(TONE_LABELS) as LandingSectionTone[]).map((tone) => (
                          <option key={tone} value={tone}>
                            {TONE_LABELS[tone]}
                          </option>
                        ))}
                      </select>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={index === 0}
                        aria-label={`Subir ${SECTION_LABELS[section.id]}`}
                        onClick={() => update({ sections: moveSection(draft.sections, section.id, -1) })}
                      >
                        ↑
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={index === draft.sections.length - 1}
                        aria-label={`Bajar ${SECTION_LABELS[section.id]}`}
                        onClick={() => update({ sections: moveSection(draft.sections, section.id, 1) })}
                      >
                        ↓
                      </Button>
                    </li>
                  );
                })}
              </ol>
            </Card>

            <Card title="Diseño">
              <p className="text-xs text-ink-muted">
                Combinaciones cerradas que funcionan en móvil y con tu color. Los colores y el estilo general salen de Ajustes.
              </p>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-ink">Letra</legend>
                <div className={cn("grid gap-2 sm:grid-cols-3", allPairFontsClassName)}>
                  {LANDING_FONT_PAIRS.map((pair) => (
                    <label
                      key={pair}
                      className={cn(
                        "flex cursor-pointer flex-col gap-1 rounded-md border p-3 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                        draft.design.fontPair === pair ? "border-ink" : "border-border",
                      )}
                    >
                      <input
                        type="radio"
                        name="landing-font-pair"
                        className="sr-only"
                        checked={draft.design.fontPair === pair}
                        onChange={() => update({ design: { ...draft.design, fontPair: pair } })}
                      />
                      <span aria-hidden="true" className="truncate text-lg text-ink" style={fontPairSampleStyle(pair)}>
                        {previewTenant.name}
                      </span>
                      <span className="text-ink-muted">{FONT_PAIR_LABELS[pair]}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <ChoiceField
                id="landing-design-hero"
                label="Primera pantalla"
                value={draft.design.hero}
                options={LANDING_HERO_VARIANTS}
                labels={HERO_LABELS}
                onChange={(hero) => update({ design: { ...draft.design, hero } })}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <ChoiceField
                  id="landing-design-services"
                  label="Servicios"
                  value={draft.design.servicesLayout}
                  options={LANDING_SERVICES_LAYOUTS}
                  labels={SERVICES_LAYOUT_LABELS}
                  onChange={(servicesLayout) => update({ design: { ...draft.design, servicesLayout } })}
                />
                <ChoiceField
                  id="landing-design-team"
                  label="Equipo"
                  value={draft.design.teamLayout}
                  options={LANDING_TEAM_LAYOUTS}
                  labels={TEAM_LAYOUT_LABELS}
                  onChange={(teamLayout) => update({ design: { ...draft.design, teamLayout } })}
                />
              </div>
              <p className="text-xs text-ink-muted">
                «Foto a pantalla completa» usa la portada de Ajustes; sin portada, una banda de tu color. «Texto y tres fotos» necesita al
                menos dos entre portada y galería.
              </p>
            </Card>

            <Card title="Cabecera">
              <p className="text-xs text-ink-muted">
                El nombre, el logo y la portada salen de Ajustes. Aquí añades una frase que presente tu negocio.
              </p>
              <TextField
                id="landing-headline"
                label="Titular"
                value={draft.headline}
                max={LIMITS.headline}
                onChange={(headline) => update({ headline })}
              />
              <TextField
                id="landing-subheadline"
                label="Subtítulo"
                value={draft.subheadline}
                max={LIMITS.subheadline}
                onChange={(subheadline) => update({ subheadline })}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <ChoiceField
                  id="landing-hero-primary"
                  label="Qué hace el botón principal"
                  value={draft.heroActions.primary}
                  options={LANDING_HERO_PRIMARY_ACTIONS}
                  labels={HERO_PRIMARY_LABELS}
                  onChange={(primary) => update({ heroActions: { ...draft.heroActions, primary } })}
                />
                <ChoiceField
                  id="landing-hero-secondary"
                  label="Segundo botón"
                  value={draft.heroActions.secondary}
                  options={LANDING_HERO_SECONDARY_ACTIONS}
                  labels={HERO_SECONDARY_LABELS}
                  onChange={(secondary) => update({ heroActions: { ...draft.heroActions, secondary } })}
                />
              </div>
              {heroActionHint(draft) ? <p className="text-xs text-status-cancelled">{heroActionHint(draft)}</p> : null}
              <label className="flex items-start gap-3 text-sm text-ink">
                <input
                  id="landing-hero-next-slot"
                  type="checkbox"
                  className="mt-0.5 size-4"
                  checked={draft.heroActions.showNextSlot}
                  onChange={(event) => update({ heroActions: { ...draft.heroActions, showNextSlot: event.target.checked } })}
                />
                <span>
                  Mostrar la próxima hora para reservar debajo de los botones
                  <span className="block text-xs text-ink-muted">
                    Por ejemplo «Próxima hora para reservar: mañana a las 10:00». Mira los próximos 4 días con horario; si no hay ninguna, no
                    se muestra.
                  </span>
                </span>
              </label>
            </Card>

            <Card title="Aviso">
              <p className="text-xs text-ink-muted">
                Una línea encima del menú, en todas las páginas de tu web: vacaciones, cambios de horario, una promoción. Con
                fecha de fin desaparece sola al terminar ese día.
              </p>
              <TextField
                id="landing-announcement"
                label="Texto del aviso"
                value={draft.announcementText}
                max={LIMITS.announcementText}
                onChange={(announcementText) => update({ announcementText })}
              />
              <div className="space-y-1">
                <label htmlFor="landing-announcement-ends" className="text-sm font-medium text-ink">
                  Mostrar hasta (opcional)
                </label>
                <input
                  id="landing-announcement-ends"
                  type="date"
                  className={cn(inputClassName, "sm:max-w-xs")}
                  value={draft.announcementEndsOn}
                  onChange={(event) => update({ announcementEndsOn: event.target.value })}
                />
              </div>
            </Card>

            <Card title="Textos de la página">
              <p className="text-xs text-ink-muted">
                Escríbelos como hablas a tus clientes. Si dejas un campo vacío, se usa el texto que ves en gris.
              </p>
              <TextField
                id="landing-book-label"
                label="Botón principal"
                value={draft.bookLabel}
                placeholder={copy("landing.cta.book")}
                max={LIMITS.bookLabel}
                onChange={(bookLabel) => update({ bookLabel })}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                {draft.sections.map((section) => (
                  <TextField
                    key={section.id}
                    id={`landing-section-title-${section.id}`}
                    label={`Título de ${SECTION_LABELS[section.id]}`}
                    value={draft.sectionTitles[section.id] ?? ""}
                    placeholder={defaultSectionTitle(section.id)}
                    max={LIMITS.sectionTitle}
                    onChange={(title) => update({ sectionTitles: { ...draft.sectionTitles, [section.id]: title } })}
                  />
                ))}
              </div>
            </Card>

            <Card title="Sobre nosotros">
              <TextField
                id="landing-about"
                label="Texto"
                multiline
                value={draft.aboutText}
                max={LIMITS.aboutText}
                onChange={(aboutText) => update({ aboutText })}
              />
              <UrlField
                upload
                id="landing-about-image"
                label="Imagen (opcional)"
                value={draft.aboutImageUrl}
                onChange={(aboutImageUrl) => update({ aboutImageUrl })}
              />
            </Card>

            <Card title="Por qué elegirnos">
              <p className="text-xs text-ink-muted">
                Hasta {LIMITS.highlights} puntos cortos que te diferencian, por ejemplo «Sin esperas» o «Precios cerrados».
              </p>
              {draft.highlights.map((item, index) => (
                <RowShell
                  key={index}
                  onRemove={() => update({ highlights: draft.highlights.filter((_, i) => i !== index) })}
                  removeLabel={`Quitar punto fuerte ${index + 1}`}
                >
                  <TextField
                    id={`landing-highlight-title-${index}`}
                    label={`Punto fuerte ${index + 1}`}
                    value={item.title}
                    max={LIMITS.highlightTitle}
                    onChange={(title) => update({ highlights: replaceAt(draft.highlights, index, { ...item, title }) })}
                  />
                  <TextField
                    id={`landing-highlight-text-${index}`}
                    label="Detalle (opcional)"
                    value={item.text}
                    max={LIMITS.highlightText}
                    onChange={(text) => update({ highlights: replaceAt(draft.highlights, index, { ...item, text }) })}
                  />
                </RowShell>
              ))}
              {draft.highlights.length < LIMITS.highlights ? (
                <Button type="button" variant="outline" size="sm" onClick={() => update({ highlights: [...draft.highlights, { title: "", text: "" }] })}>
                  Añadir punto fuerte
                </Button>
              ) : null}
            </Card>

            <Card title="Servicios">
              <p className="text-xs text-ink-muted">
                El nombre, la duración y el precio salen de Servicios. Aquí añades una frase que explique cada uno (opcional). Si el
                servicio ya tiene descripción propia en su ficha, la página usa esa. Los productos activos salen solos en su sección.
              </p>
              {activeServices.length === 0 ? (
                <p className="text-sm text-ink-muted">No hay servicios activos.</p>
              ) : (
                activeServices.map((service) => (
                  <TextField
                    key={service.id}
                    id={`landing-service-desc-${service.id}`}
                    label={service.name}
                    value={draft.serviceDescriptions[service.id] ?? ""}
                    max={LIMITS.serviceDescription}
                    onChange={(text) => update({ serviceDescriptions: { ...draft.serviceDescriptions, [service.id]: text } })}
                  />
                ))
              )}
            </Card>

            <Card title="Equipo">
              <p className="text-xs text-ink-muted">
                Las personas y salas activas de Recursos. Añade su cargo, una foto (URL https) y una presentación si quieres; sin foto se muestran sus
                iniciales. Cada uno tiene su propia ficha pública con sus servicios y su horario.
              </p>
              {activeResources.length === 0 ? (
                <p className="text-sm text-ink-muted">No hay recursos activos.</p>
              ) : (
                activeResources.map((resource) => {
                  const profile = draft.teamProfiles[resource.id] ?? { role: "", photoUrl: "", bio: "" };
                  return (
                    <fieldset key={resource.id} className="space-y-2 rounded-md border border-border p-3">
                      <legend className="px-1 text-sm font-medium text-ink">{resource.name}</legend>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <TextField
                          id={`landing-team-role-${resource.id}`}
                          label="Cargo"
                          value={profile.role}
                          max={LIMITS.teamRole}
                          onChange={(role) => update({ teamProfiles: { ...draft.teamProfiles, [resource.id]: { ...profile, role } } })}
                        />
                        <UrlField
                          upload
                          id={`landing-team-photo-${resource.id}`}
                          label="Foto"
                          value={profile.photoUrl}
                          onChange={(photoUrl) => update({ teamProfiles: { ...draft.teamProfiles, [resource.id]: { ...profile, photoUrl } } })}
                        />
                      </div>
                      <TextField
                        id={`landing-team-bio-${resource.id}`}
                        label="Presentación (sale en su ficha)"
                        value={profile.bio}
                        max={LIMITS.teamBio}
                        multiline
                        onChange={(bio) => update({ teamProfiles: { ...draft.teamProfiles, [resource.id]: { ...profile, bio } } })}
                      />
                    </fieldset>
                  );
                })
              )}
            </Card>

            <Card title="Galería">
              <p className="text-xs text-ink-muted">
                Hasta {LIMITS.galleryItems} imágenes. La descripción la leen los lectores de pantalla. Con la página
                publicada, la imagen de portada y las primeras de la galería se muestran también junto al formulario de
                reserva.
              </p>
              {draft.gallery.map((item, index) => (
                <RowShell
                  key={index}
                  onRemove={() => update({ gallery: draft.gallery.filter((_, i) => i !== index) })}
                  removeLabel={`Quitar imagen ${index + 1}`}
                >
                  <UrlField
                    upload
                    id={`landing-gallery-url-${index}`}
                    label={`Imagen ${index + 1}`}
                    value={item.url}
                    onChange={(url) => update({ gallery: replaceAt(draft.gallery, index, { ...item, url }) })}
                  />
                  <TextField
                    id={`landing-gallery-alt-${index}`}
                    label="Descripción"
                    value={item.alt}
                    max={LIMITS.imageAlt}
                    onChange={(alt) => update({ gallery: replaceAt(draft.gallery, index, { ...item, alt }) })}
                  />
                </RowShell>
              ))}
              {draft.gallery.length < LIMITS.galleryItems ? (
                <Button type="button" variant="outline" size="sm" onClick={() => update({ gallery: [...draft.gallery, { url: "", alt: "" }] })}>
                  Añadir imagen
                </Button>
              ) : null}
            </Card>

            <Card title="Opiniones de clientes">
              <p className="text-xs text-ink-muted">
                Publica solo opiniones reales y con permiso de quien las escribió. Pon solo el nombre de pila, nunca el apellido ni
                el teléfono. Hasta {LIMITS.testimonials}.
              </p>
              {draft.testimonials.map((item, index) => (
                <RowShell
                  key={index}
                  onRemove={() => update({ testimonials: draft.testimonials.filter((_, i) => i !== index) })}
                  removeLabel={`Quitar opinión ${index + 1}`}
                >
                  <TextField
                    id={`landing-testimonial-quote-${index}`}
                    label={`Opinión ${index + 1}`}
                    multiline
                    value={item.quote}
                    max={LIMITS.testimonialQuote}
                    onChange={(quote) => update({ testimonials: replaceAt(draft.testimonials, index, { ...item, quote }) })}
                  />
                  <TextField
                    id={`landing-testimonial-author-${index}`}
                    label="Nombre de pila"
                    value={item.author}
                    max={LIMITS.testimonialAuthor}
                    onChange={(author) => update({ testimonials: replaceAt(draft.testimonials, index, { ...item, author }) })}
                  />
                </RowShell>
              ))}
              {draft.testimonials.length < LIMITS.testimonials ? (
                <Button type="button" variant="outline" size="sm" onClick={() => update({ testimonials: [...draft.testimonials, { quote: "", author: "" }] })}>
                  Añadir opinión
                </Button>
              ) : null}
            </Card>

            <Card title="Ubicación y contacto">
              <TextField id="landing-address" label="Dirección" value={draft.address} max={LIMITS.address} onChange={(address) => update({ address })} />
              <UrlField
                id="landing-maps"
                label="Enlace de mapa (URL https, p. ej. de Google Maps)"
                value={draft.mapsUrl}
                onChange={(mapsUrl) => update({ mapsUrl })}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField id="landing-phone" label="Teléfono público" type="tel" value={draft.phone} max={LIMITS.phone} onChange={(phone) => update({ phone })} />
                <TextField id="landing-email" label="Email público" type="email" value={draft.email} max={LIMITS.email} onChange={(email) => update({ email })} />
              </div>
              <TextField
                id="landing-whatsapp"
                label="WhatsApp para clientes (con prefijo de país)"
                type="tel"
                value={draft.whatsapp}
                placeholder="+34 600 123 456"
                max={LIMITS.whatsapp}
                onChange={(whatsapp) => update({ whatsapp })}
              />
              <p className="text-xs text-ink-muted">
                Se publican tal cual. Con WhatsApp, la página muestra «Escribir por WhatsApp» y un botón junto a «Reservar» en el
                móvil. El número que usa el sistema para enviar mensajes no se publica nunca.
              </p>
              {draft.social.map((link, index) => (
                <RowShell
                  key={index}
                  onRemove={() => update({ social: draft.social.filter((_, i) => i !== index) })}
                  removeLabel={`Quitar red ${index + 1}`}
                >
                  <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
                    <div className="space-y-1">
                      <label htmlFor={`landing-social-network-${index}`} className="text-sm font-medium text-ink">
                        Red
                      </label>
                      <select
                        id={`landing-social-network-${index}`}
                        className={inputClassName}
                        value={link.network}
                        onChange={(event) =>
                          update({
                            social: replaceAt(draft.social, index, { ...link, network: event.target.value as LandingSocialNetwork }),
                          })
                        }
                      >
                        {LANDING_SOCIAL_NETWORKS.map((network) => (
                          <option key={network} value={network}>
                            {SOCIAL_LABELS[network]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <UrlField
                      id={`landing-social-url-${index}`}
                      label="Enlace (URL https)"
                      value={link.url}
                      onChange={(url) => update({ social: replaceAt(draft.social, index, { ...link, url }) })}
                    />
                  </div>
                </RowShell>
              ))}
              {draft.social.length < LIMITS.socialLinks ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => update({ social: [...draft.social, { network: "instagram", url: "" }] })}
                >
                  Añadir red social
                </Button>
              ) : null}
            </Card>

            <Card title="Preguntas frecuentes">
              {draft.faq.map((item, index) => (
                <RowShell
                  key={index}
                  onRemove={() => update({ faq: draft.faq.filter((_, i) => i !== index) })}
                  removeLabel={`Quitar pregunta ${index + 1}`}
                >
                  <TextField
                    id={`landing-faq-q-${index}`}
                    label={`Pregunta ${index + 1}`}
                    value={item.question}
                    max={LIMITS.faqQuestion}
                    onChange={(question) => update({ faq: replaceAt(draft.faq, index, { ...item, question }) })}
                  />
                  <TextField
                    id={`landing-faq-a-${index}`}
                    label="Respuesta"
                    multiline
                    value={item.answer}
                    max={LIMITS.faqAnswer}
                    onChange={(answer) => update({ faq: replaceAt(draft.faq, index, { ...item, answer }) })}
                  />
                </RowShell>
              ))}
              {draft.faq.length < LIMITS.faqItems ? (
                <Button type="button" variant="outline" size="sm" onClick={() => update({ faq: [...draft.faq, { question: "", answer: "" }] })}>
                  Añadir pregunta
                </Button>
              ) : null}
            </Card>

            <Card title="Páginas propias">
              <p className="text-xs text-ink-muted">
                Hasta {LIMITS.pages} páginas con texto tuyo: bonos regalo, cómo llegar, normas del centro. Salen en el pie de la web y, si
                quieres, en el menú. En el texto, una línea en blanco separa párrafos, «## » al principio de una línea crea un
                subtítulo y «- » un punto de una lista.
              </p>
              {draft.pages.map((page, index) => (
                <RowShell
                  key={index}
                  onRemove={() => update({ pages: draft.pages.filter((_, i) => i !== index) })}
                  removeLabel={`Quitar página ${index + 1}`}
                >
                  <TextField
                    id={`landing-page-title-${index}`}
                    label={`Título de la página ${index + 1}`}
                    value={page.title}
                    max={LIMITS.pageTitle}
                    onChange={(title) => {
                      // The address follows the title until the user writes their own.
                      const followsTitle = page.slug === "" || page.slug === pageSlugFromTitle(page.title);
                      update({ pages: replaceAt(draft.pages, index, { ...page, title, slug: followsTitle ? pageSlugFromTitle(title) : page.slug }) });
                    }}
                  />
                  <div className="space-y-1">
                    <label htmlFor={`landing-page-slug-${index}`} className="text-sm font-medium text-ink">
                      Dirección
                    </label>
                    <div className="flex items-center gap-1 text-sm text-ink-muted">
                      <span className="shrink-0">/{previewTenant.slug}/p/</span>
                      <input
                        id={`landing-page-slug-${index}`}
                        className={inputClassName}
                        maxLength={LIMITS.pageSlug}
                        value={page.slug}
                        onChange={(event) => update({ pages: replaceAt(draft.pages, index, { ...page, slug: normalizePageSlugInput(event.target.value) }) })}
                      />
                    </div>
                  </div>
                  <TextField
                    id={`landing-page-body-${index}`}
                    label="Texto"
                    multiline
                    rows={10}
                    value={page.body}
                    max={LIMITS.pageBody}
                    onChange={(body) => update({ pages: replaceAt(draft.pages, index, { ...page, body }) })}
                  />
                  <label className="flex items-center gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={page.inNav}
                      onChange={(event) => update({ pages: replaceAt(draft.pages, index, { ...page, inNav: event.target.checked }) })}
                    />
                    Mostrar también en el menú de arriba
                  </label>
                </RowShell>
              ))}
              {draft.pages.length < LIMITS.pages ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => update({ pages: [...draft.pages, { slug: "", title: "", body: "", inNav: false }] })}
                >
                  Añadir página
                </Button>
              ) : null}
            </Card>

            <Card title="Buscadores">
              <TextField
                id="landing-seo"
                label="Descripción para Google y redes sociales"
                multiline
                value={draft.seoDescription}
                max={LIMITS.seoDescription}
                onChange={(seoDescription) => update({ seoDescription })}
              />
            </Card>

            <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-border bg-background py-3">
              <Button type="submit" disabled={saving}>
                {saving ? "Guardando…" : "Guardar"}
              </Button>
              <p role="status" className="text-sm text-ink-muted">
                {savedAt ? (savedEnabled ? "Guardado y publicado." : "Guardado. La página no está publicada.") : ""}
              </p>
              {saveError ? (
                <p role="alert" className="tactile-error-shake w-full text-sm text-status-cancelled">
                  {saveError}
                </p>
              ) : null}
            </div>
          </form>

          <section aria-label="Vista previa" className="xl:sticky xl:top-4">
            <p className="mb-2 text-sm font-medium text-ink">Vista previa</p>
            {/* `inert` goes on the INNER wrapper: on the scroll container itself it also swallowed wheel and touch
                scrolling, so only the top of the page was ever visible. The container stays focusable so the
                preview scrolls with the keyboard too. */}
            <div tabIndex={0} aria-label="Vista previa desplazable" className="max-h-[80vh] overflow-auto rounded-lg border border-border">
              <div
                inert
                // The pair's variables must be re-read here: the body font is resolved on the dashboard's
                // `[data-mood]` root, so overriding the variable alone would not change it.
                style={{ ...previewStyle, ...previewFonts.style, fontFamily: "var(--font-mood-body)" }}
                className={cn("bg-background text-foreground", previewFonts.className)}
              >
                <LandingPage
                  tenant={previewTenant}
                  landing={previewLanding}
                  data={{
                    services: services
                      ? services.filter((s) => s.isActive).map((s) => ({
                            id: s.id,
                            name: s.name,
                            durationMin: s.durationMin,
                            price: s.price,
                            description: s.description ?? null,
                            imageUrl: s.imageUrl ?? null,
                          }))
                      : null,
                    resources: resources ? resources.filter((r) => r.isActive).map((r) => ({ id: r.id, name: r.name })) : null,
                    products: products
                      ? products
                          .filter((p) => p.isActive)
                          .map((p) => ({ id: p.id, name: p.name, description: p.description, price: p.price, imageUrl: p.imageUrl }))
                      : null,
                  }}
                  preview
                />
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

/** Says before saving why the hero buttons would be refused (same rules as the API). */
function heroActionHint(draft: LandingDraft): string | null {
  const { primary, secondary } = draft.heroActions;
  const used = [primary, secondary];
  if (used.includes("whatsapp") && !draft.whatsapp.trim()) {
    return "Para el botón de WhatsApp, rellena «WhatsApp para clientes» en Ubicación y contacto.";
  }
  if (used.includes("call") && !draft.phone.trim()) {
    return "Para el botón de llamar, rellena «Teléfono público» en Ubicación y contacto.";
  }
  if (primary === secondary) {
    return "Los dos botones hacen lo mismo: elige otra cosa para el segundo o «Ninguno».";
  }
  return null;
}

function replaceAt<T>(list: readonly T[], index: number, value: T): T[] {
  return list.map((item, i) => (i === index ? value : item));
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-3 rounded-lg border border-border bg-card p-4">
      <legend className="px-1 text-sm font-semibold text-ink">{title}</legend>
      {children}
    </fieldset>
  );
}

function RowShell({ children, onRemove, removeLabel }: { children: ReactNode; onRemove: () => void; removeLabel: string }) {
  return (
    <div className="space-y-3 rounded-md border border-border p-3">
      {children}
      <Button type="button" variant="ghost" size="sm" onClick={onRemove} aria-label={removeLabel}>
        Quitar
      </Button>
    </div>
  );
}

function TextField({
  id,
  label,
  value,
  max,
  onChange,
  multiline = false,
  rows = 4,
  type = "text",
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  max: number;
  onChange: (value: string) => void;
  multiline?: boolean;
  rows?: number;
  type?: "text" | "tel" | "email";
  placeholder?: string;
}) {
  const counterId = `${id}-count`;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      {multiline ? (
        <textarea
          id={id}
          rows={rows}
          maxLength={max}
          aria-describedby={counterId}
          className={inputClassName}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          id={id}
          type={type}
          placeholder={placeholder}
          maxLength={max}
          aria-describedby={counterId}
          className={inputClassName}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      <p id={counterId} className="text-right text-xs text-ink-muted">
        {value.length}/{max}
      </p>
    </div>
  );
}

function ChoiceField<T extends string>({
  id,
  label,
  value,
  options,
  labels,
  onChange,
}: {
  id: string;
  label: string;
  value: T;
  options: readonly T[];
  labels: Record<T, string>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      <select
        id={id}
        className={inputClassName}
        value={value}
        onChange={(event) => {
          const next = options.find((option) => option === event.target.value);
          if (next) onChange(next);
        }}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {labels[option]}
          </option>
        ))}
      </select>
    </div>
  );
}

function UrlField({
  id,
  label,
  value,
  onChange,
  upload = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Hito 25c: an image field, with "Subir imagen" under it. */
  upload?: boolean;
}) {
  const invalid = value.trim().length > 0 && !looksLikeHttpsUrl(value);
  const hintId = `${id}-hint`;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      <input
        id={id}
        type="url"
        inputMode="url"
        placeholder="https://…"
        maxLength={LIMITS.url}
        aria-invalid={invalid}
        aria-describedby={invalid ? hintId : undefined}
        className={cn(inputClassName, invalid && "border-status-cancelled")}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {invalid ? (
        <p id={hintId} className="text-xs text-status-cancelled">
          Tiene que empezar por https://
        </p>
      ) : null}
      {upload ? <ImageUploadButton describedFor={label} onUploaded={onChange} /> : null}
    </div>
  );
}
