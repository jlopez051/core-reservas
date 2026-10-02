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
import type { UserDto } from "@/types/user";

/**
 * Client-side form-state schema for BOTH create and edit mode. Mirrors the
 * SHAPE/format rules of `apps/api/src/schemas/user.schema.ts` (re-read
 * directly before writing this, not from memory) and the predicates from
 * `apps/api/src/validation/user.rules.ts` (`isNonBlankName`,
 * `isValidPhoneNumber` — same `^\+?[0-9]{6,15}$` pattern) — client-side UX
 * pre-check only, the backend independently re-validates.
 *
 * `phoneNumber` stays IN this schema even though it is never sent on
 * `PATCH` (see `onValid` below): the field is always present in the form
 * (read-only/disabled in edit mode, pre-filled with the existing, already-valid
 * value), so validating it uniformly is simpler than forking the schema by
 * mode — and harmless, since a disabled input's DOM value never changes
 * from the value `reset()` set it to.
 */
const clientFormSchema = z.object({
  name: z
    .string()
    .min(1, "El nombre es obligatorio.")
    .refine((value) => value.trim().length > 0, { message: "El nombre no puede estar vacío." }),
  phoneNumber: z
    .string()
    .min(1, "El teléfono es obligatorio.")
    .refine((value) => /^\+?[0-9]{6,15}$/.test(value), {
      message: "El teléfono debe ser solo dígitos (6-15), con un '+' opcional al inicio.",
    }),
});

type ClientFormValues = z.infer<typeof clientFormSchema>;

export function ClientFormDialog({
  open,
  onOpenChange,
  user,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `null` = create mode; otherwise the `User` (cliente final) being
   * edited — only its `name` is editable. Only `id`/`name`/`phoneNumber`
   * are read, so the CRM profile (Hito 20) can pass its own shape. */
  user: Pick<UserDto, "id" | "name" | "phoneNumber"> | null;
  onSaved: (user: UserDto) => void;
}) {
  const {
    register,
    handleValidatedSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useZodForm(clientFormSchema, { defaultValues: { name: "", phoneNumber: "" } });

  // Same shape as `/resources`/`/services`' form dialogs (Hito 7 Tanda 1):
  // `reset()` is a react-hook-form method, not this component's own
  // `useState` setter, so it doesn't trip `react-hooks/set-state-in-effect`.
  // A local `useState` for a "form banner error" WOULD trip it (verified —
  // see the deviation note below), so server errors are surfaced through
  // RHF's own `setError` channel instead, exactly like `resource-form-dialog.tsx`
  // attaches every server error to `name` regardless of cause.
  useEffect(() => {
    if (open) {
      reset({ name: user?.name ?? "", phoneNumber: user?.phoneNumber ?? "" });
    }
  }, [open, user, reset]);

  async function onValid(values: ClientFormValues) {
    try {
      // `phoneNumber` is immutable after creation (`apps/api/src/schemas/user.schema.ts#updateUserSchema`
      // is `.strict()` and rejects a body containing it with 400) — PATCH sends `name` ONLY, never the
      // form's `phoneNumber` value, regardless of whether it changed (it can't have, the input is disabled
      // in edit mode).
      const saved = user
        ? await apiPatch<UserDto>(`/api/users/${user.id}`, { name: values.name })
        : await apiPost<UserDto>("/api/users", { name: values.name, phoneNumber: values.phoneNumber });
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      setError("name", {
        type: "server",
        message: isApiRequestError(err) ? err.message : "No se pudo guardar el cliente.",
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleValidatedSubmit(onValid)} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{user ? "Editar cliente" : "Nuevo cliente"}</DialogTitle>
            <DialogDescription>
              Un User es un cliente final que reserva a través de WhatsApp o del panel.
              {user && " El teléfono no se puede editar una vez creado el cliente."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1">
            <label htmlFor="client-name" className="text-sm font-medium text-ink">
              Nombre
            </label>
            <input id="client-name" type="text" className={inputClassName} {...register("name")} />
            {errors.name && (
              <p role="alert" className="text-xs text-status-cancelled">
                {errors.name.message}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="client-phone" className="text-sm font-medium text-ink">
              Teléfono
            </label>
            <input
              id="client-phone"
              type="tel"
              className={cnDisabled(!!user)}
              disabled={!!user}
              {...register("phoneNumber")}
            />
            {errors.phoneNumber && (
              <p role="alert" className="text-xs text-status-cancelled">
                {errors.phoneNumber.message}
              </p>
            )}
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

function cnDisabled(disabled: boolean): string {
  return disabled ? `${inputClassName} cursor-not-allowed opacity-60` : inputClassName;
}
