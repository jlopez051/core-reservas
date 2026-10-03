"use client";

import { ImageUploadButton } from "@/components/dashboard/image-upload-button";
import { useEffect } from "react";
import { z } from "zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useZodForm } from "@/hooks/use-zod-form";
import { apiPatch, apiPost, isApiRequestError } from "@/lib/api-client";
import { LandingImage } from "@/components/public/landing/landing-image";
import { isHttpsImageUrl, toNullableText } from "@/lib/product-format";
import type { ServiceDto } from "@/types/service";

/** Mirrors `apps/api/src/schemas/service.schema.ts#SERVICE_DESCRIPTION_MAX`. */
const SERVICE_DESCRIPTION_MAX = 2000;

/**
 * Mirrors `apps/api/src/schemas/service.schema.ts#createServiceSchema`
 * field-for-field, re-implementing the exact predicates from
 * `apps/api/src/validation/service.rules.ts` (`isNonBlankName`,
 * `isPositiveIntegerDuration`, `isNonNegativePrice`) — client-side UX
 * pre-check only, the backend independently re-validates and remains the
 * real source of truth (root CLAUDE.md section 5 / task brief).
 *
 * `durationMin`/`price` are bound with `register(name, { valueAsNumber:
 * true })` (see below) so the values reaching this schema are already
 * `number`s (or `NaN` for an empty/non-numeric input, which both refines
 * below correctly reject) — no separate `z.coerce` needed.
 */
const serviceFormSchema = z.object({
  name: z
    .string()
    .min(1, "El nombre es obligatorio.")
    .refine((value) => value.trim().length > 0, { message: "El nombre no puede estar vacío." }),
  durationMin: z
    .number()
    .refine((value) => Number.isInteger(value) && value > 0, {
      message: "La duración debe ser un número entero positivo (minutos).",
    }),
  price: z
    .number()
    .refine((value) => Number.isFinite(value) && value >= 0, {
      message: "El precio debe ser un número mayor o igual que 0.",
    }),
  // Hito 23a: optional, shown on the service sheet.
  description: z.string().max(SERVICE_DESCRIPTION_MAX, `Máximo ${SERVICE_DESCRIPTION_MAX} caracteres.`),
  imageUrl: z.string().refine((value) => value.trim() === "" || isHttpsImageUrl(value.trim()), {
    message: "Pega un enlace que empiece por https://",
  }),
});

type ServiceFormValues = z.infer<typeof serviceFormSchema>;

export function ServiceFormDialog({
  open,
  onOpenChange,
  service,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `null` = create mode; otherwise the `Service` being edited. */
  service: ServiceDto | null;
  onSaved: (service: ServiceDto) => void;
}) {
  const {
    register,
    handleValidatedSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useZodForm(serviceFormSchema, { defaultValues: { name: "", durationMin: 30, price: 0, description: "", imageUrl: "" } });

  useEffect(() => {
    if (open) {
      reset({
        name: service?.name ?? "",
        // `service.price` arrives as a STRING (Prisma Decimal, see
        // `types/service.ts`) — parse to a number for the editable form.
        durationMin: service?.durationMin ?? 30,
        price: service ? Number(service.price) : 0,
        description: service?.description ?? "",
        imageUrl: service?.imageUrl ?? "",
      });
    }
  }, [open, service, reset]);

  const previewUrl = watch("imageUrl").trim();

  async function onValid(values: ServiceFormValues) {
    const payload = {
      ...values,
      description: toNullableText(values.description),
      imageUrl: toNullableText(values.imageUrl),
    };
    try {
      const saved = service
        ? await apiPatch<ServiceDto>(`/api/services/${service.id}`, payload)
        : await apiPost<ServiceDto>("/api/services", payload);
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      const message = isApiRequestError(err) ? err.message : "No se pudo guardar el servicio.";
      setError("name", { type: "server", message });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleValidatedSubmit(onValid)} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{service ? "Editar servicio" : "Nuevo servicio"}</DialogTitle>
            <DialogDescription>Un Service es un servicio ofrecido por tu negocio.</DialogDescription>
          </DialogHeader>

          <div className="space-y-1">
            <label htmlFor="service-name" className="text-sm font-medium text-ink">
              Nombre
            </label>
            <input id="service-name" type="text" className={inputClassName} {...register("name")} />
            {errors.name && (
              <p role="alert" className="text-xs text-status-cancelled">
                {errors.name.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="service-duration" className="text-sm font-medium text-ink">
                Duración (min)
              </label>
              <input
                id="service-duration"
                type="number"
                step={1}
                className={inputClassName}
                {...register("durationMin", { valueAsNumber: true })}
              />
              {errors.durationMin && (
                <p role="alert" className="text-xs text-status-cancelled">
                  {errors.durationMin.message}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="service-price" className="text-sm font-medium text-ink">
                Precio
              </label>
              <input
                id="service-price"
                type="number"
                step="0.01"
                className={inputClassName}
                {...register("price", { valueAsNumber: true })}
              />
              {errors.price && (
                <p role="alert" className="text-xs text-status-cancelled">
                  {errors.price.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="service-description" className="text-sm font-medium text-ink">
              Descripción (opcional)
            </label>
            <textarea id="service-description" rows={3} className={inputClassName} {...register("description")} />
            {errors.description && (
              <p role="alert" className="text-xs text-status-cancelled">
                {errors.description.message}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="service-image" className="text-sm font-medium text-ink">
              Foto (opcional)
            </label>
            <input id="service-image" type="url" inputMode="url" placeholder="https://…" className={inputClassName} {...register("imageUrl")} />
            <ImageUploadButton describedFor="Foto del servicio" onUploaded={(url) => setValue("imageUrl", url, { shouldValidate: true, shouldDirty: true })} />
            {errors.imageUrl && (
              <p role="alert" className="text-xs text-status-cancelled">
                {errors.imageUrl.message}
              </p>
            )}
          </div>
          {previewUrl !== "" && isHttpsImageUrl(previewUrl) && (
            <LandingImage key={previewUrl} src={previewUrl} alt="Vista previa de la foto" className="h-32 w-full rounded-md object-cover" />
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Guardando…" : "Guardar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const inputClassName =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
