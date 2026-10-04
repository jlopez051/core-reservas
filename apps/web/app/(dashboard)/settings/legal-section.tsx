"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import type { TenantLegalInfo } from "@core-reservas/types";
import { Button } from "@/components/ui/button";
import { useZodForm } from "@/hooks/use-zod-form";
import { apiGet, apiPatch, isApiRequestError } from "@/lib/api-client";

const legalFormSchema = z.object({
  legalName: z.string().max(160, "Máximo 160 caracteres."),
  taxId: z.string().max(32, "Máximo 32 caracteres."),
  address: z.string().max(240, "Máximo 240 caracteres."),
  contactEmail: z
    .string()
    .max(254, "Máximo 254 caracteres.")
    .refine((value) => value.trim().length === 0 || z.email().safeParse(value.trim()).success, {
      message: "Escribe un email válido, o déjalo vacío.",
    }),
});

type LegalFormValues = z.infer<typeof legalFormSchema>;

const FIELDS: ReadonlyArray<{ name: keyof LegalFormValues; label: string; placeholder: string; type?: string }> = [
  { name: "legalName", label: "Razón social o nombre del titular", placeholder: "Estudio Ejemplo S.L." },
  { name: "taxId", label: "NIF / CIF", placeholder: "B12345678" },
  { name: "address", label: "Dirección fiscal", placeholder: "Calle Mayor 1, 28001 Madrid" },
  { name: "contactEmail", label: "Email para temas de privacidad", placeholder: "privacidad@tunegocio.com", type: "email" },
];

function toFormValues(legal: TenantLegalInfo): LegalFormValues {
  return {
    legalName: legal.legalName ?? "",
    taxId: legal.taxId ?? "",
    address: legal.address ?? "",
    contactEmail: legal.contactEmail ?? "",
  };
}

/**
 * "Datos legales" card of `/settings` (Hito 22a). `TENANT_ADMIN` only: the
 * parent renders it only for admins. Feeds the data-protection notice of the
 * public portal (`/{slug}/privacidad` and Paso 3); empty fields fall back to the
 * business name and the landing contact. Saves the whole object; an empty field
 * is sent as `""` and stored as `null` by the API.
 */
export function LegalSettingsSection({ tenantId, slug }: { tenantId: string; slug: string | null }) {
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const {
    register,
    handleValidatedSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useZodForm(legalFormSchema, { defaultValues: toFormValues({ legalName: null, taxId: null, address: null, contactEmail: null }) });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await apiGet<TenantLegalInfo>(`/api/tenants/${tenantId}/legal`);
        if (!cancelled) reset(toFormValues(data));
      } catch {
        if (!cancelled) setLoadError("No se pudieron cargar los datos legales.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [tenantId, reset]);

  async function onValid(values: LegalFormValues) {
    setSaveSuccess(false);
    try {
      const saved = await apiPatch<TenantLegalInfo>(`/api/tenants/${tenantId}/legal`, {
        legalName: values.legalName,
        taxId: values.taxId,
        address: values.address,
        contactEmail: values.contactEmail,
      });
      reset(toFormValues(saved));
      setSaveSuccess(true);
    } catch (err) {
      setError("legalName", {
        type: "server",
        message: isApiRequestError(err) ? err.message : "No se pudieron guardar los datos legales.",
      });
    }
  }

  return (
    <section id="legal" aria-labelledby="settings-legal-title" className="scroll-mt-6 space-y-4 rounded-lg border border-border bg-card p-4">
      <div>
        <h2 id="settings-legal-title" className="text-sm font-semibold text-ink">
          Datos legales
        </h2>
        <p className="text-xs text-ink-muted">
          Aparecen en el aviso de privacidad de tu página de reservas
          {slug ? (
            <>
              {" "}
              (
              <a href={`/${encodeURIComponent(slug)}/privacidad`} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                ver aviso
              </a>
              )
            </>
          ) : null}
          . Tu negocio es el responsable de los datos de tus clientes. Si dejas un campo vacío se usa el nombre de tu
          negocio y el contacto de tu página web.
        </p>
      </div>

      {loadError ? (
        <p role="alert" className="text-sm text-status-cancelled">
          {loadError}
        </p>
      ) : isLoading ? (
        <p className="text-sm text-ink-muted">Cargando…</p>
      ) : (
        <form onSubmit={handleValidatedSubmit(onValid)} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map((field) => (
              <div key={field.name} className="space-y-1">
                <label htmlFor={`settings-legal-${field.name}`} className="text-sm font-medium text-ink">
                  {field.label}
                </label>
                <input
                  id={`settings-legal-${field.name}`}
                  type={field.type ?? "text"}
                  placeholder={field.placeholder}
                  className={inputClassName}
                  {...register(field.name)}
                />
                {errors[field.name] ? (
                  <p role="alert" className="text-xs text-status-cancelled">
                    {errors[field.name]?.message}
                  </p>
                ) : null}
              </div>
            ))}
          </div>

          {saveSuccess ? (
            <p role="status" className="tactile-success text-sm text-status-confirmed-foreground">
              Datos legales guardados.
            </p>
          ) : null}

          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Guardando…" : "Guardar datos legales"}
          </Button>
        </form>
      )}
    </section>
  );
}

const inputClassName =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";
