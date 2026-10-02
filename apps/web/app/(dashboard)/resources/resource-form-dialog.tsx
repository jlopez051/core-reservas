"use client";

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
import type { ResourceDto, ResourceKind } from "@/types/resource";

/** Hito 21c: how `Resource.kind` reads in the panel. */
export const RESOURCE_KIND_LABELS: Record<ResourceKind, string> = {
  PERSON: "Persona",
  SPACE: "Espacio o equipo",
};

/**
 * Mirrors `apps/api/src/schemas/resource.schema.ts#createResourceSchema`
 * field-for-field, re-implementing the exact predicate from
 * `apps/api/src/validation/resource.rules.ts#isNonBlankName` — client-side
 * UX pre-check only, the backend independently re-validates and remains
 * the real source of truth (root CLAUDE.md section 5 / task brief).
 */
const resourceFormSchema = z.object({
  name: z
    .string()
    .min(1, "El nombre es obligatorio.")
    .refine((value) => value.trim().length > 0, { message: "El nombre no puede estar vacío." }),
  kind: z.enum(["PERSON", "SPACE"]),
});

type ResourceFormValues = z.infer<typeof resourceFormSchema>;

export function ResourceFormDialog({
  open,
  onOpenChange,
  resource,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `null` = create mode; otherwise the `Resource` being edited. */
  resource: ResourceDto | null;
  onSaved: (resource: ResourceDto) => void;
}) {
  const {
    register,
    handleValidatedSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useZodForm(resourceFormSchema, { defaultValues: { name: "", kind: "PERSON" } });

  useEffect(() => {
    if (open) {
      reset({ name: resource?.name ?? "", kind: resource?.kind ?? "PERSON" });
    }
  }, [open, resource, reset]);

  async function onValid(values: ResourceFormValues) {
    try {
      const saved = resource
        ? await apiPatch<ResourceDto>(`/api/resources/${resource.id}`, values)
        : await apiPost<ResourceDto>("/api/resources", values);
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      setError("name", {
        type: "server",
        message: isApiRequestError(err) ? err.message : "No se pudo guardar el recurso.",
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleValidatedSubmit(onValid)} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{resource ? "Editar recurso" : "Nuevo recurso"}</DialogTitle>
            <DialogDescription>
              Lo que se reserva: una persona del equipo, una sala o un equipo. El horario, los servicios y
              las ausencias se configuran en su ficha.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1">
            <label htmlFor="resource-name" className="text-sm font-medium text-ink">
              Nombre
            </label>
            <input id="resource-name" type="text" className={inputClassName} {...register("name")} />
            {errors.name && (
              <p role="alert" className="text-xs text-status-cancelled">
                {errors.name.message}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="resource-kind" className="text-sm font-medium text-ink">
              Tipo
            </label>
            <select id="resource-kind" className={inputClassName} {...register("kind")}>
              {(Object.keys(RESOURCE_KIND_LABELS) as ResourceKind[]).map((kind) => (
                <option key={kind} value={kind}>
                  {RESOURCE_KIND_LABELS[kind]}
                </option>
              ))}
            </select>
          </div>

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
