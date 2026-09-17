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
import type { OperatorDto } from "@/types/operator";

/**
 * Mirrors `apps/api/src/schemas/operator.schema.ts` field-for-field
 * (re-read directly before writing this, not from memory) and the
 * predicates from `apps/api/src/validation/operator.rules.ts`
 * (`isValidEmail`'s basic structural pattern, `isValidPassword`'s 8-char
 * minimum) — client-side UX pre-check only, the backend independently
 * re-validates and remains the real source of truth.
 *
 * `password` is validated DIFFERENTLY by mode, hence `buildOperatorFormSchema(mode)`
 * instead of one static schema: `createOperatorSchema#password` is
 * required (min 8 chars); `updateOperatorSchema` is `.partial()`, and this
 * dialog's edit UX treats an EMPTY password field as "leave unchanged"
 * (never sent in the `PATCH` body — see `onValid`), so in edit mode an
 * empty string is valid, but a non-empty one still needs >= 8 chars. Both
 * variants produce the exact same `z.infer` shape (`.refine()` never
 * changes a schema's inferred TS type), so `useZodForm`'s generic stays
 * stable regardless of which mode's schema instance is passed to it.
 */
function buildOperatorFormSchema(mode: "create" | "edit") {
  return z
    .object({
      email: z
        .string()
        .min(1, "El email es obligatorio.")
        .refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), {
          message: "El email no tiene un formato válido.",
        }),
      password: z.string(),
      role: z.enum(["TENANT_ADMIN", "TENANT_STAFF"], "Selecciona un rol."),
    })
    .refine(
      (data) => (mode === "create" ? data.password.length >= 8 : data.password.length === 0 || data.password.length >= 8),
      {
        message:
          mode === "create"
            ? "La contraseña debe tener al menos 8 caracteres."
            : "Deja la contraseña en blanco para no cambiarla, o escribe al menos 8 caracteres.",
        path: ["password"],
      },
    );
}

type OperatorFormValues = z.infer<ReturnType<typeof buildOperatorFormSchema>>;

export function OperatorFormDialog({
  open,
  onOpenChange,
  operator,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `null` = create mode; otherwise the `Operator` being edited. Toggling
   * `isActive` is a separate action on `team/page.tsx`'s row, not part of
   * this dialog (task brief). */
  operator: OperatorDto | null;
  onSaved: (operator: OperatorDto) => void;
}) {
  const mode = operator ? "edit" : "create";
  const {
    register,
    handleValidatedSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useZodForm(buildOperatorFormSchema(mode), {
    defaultValues: { email: "", password: "", role: "TENANT_STAFF" },
  });

  useEffect(() => {
    if (open) {
      reset({
        email: operator?.email ?? "",
        // Edit mode always starts blank — see the module doc comment,
        // blank means "leave unchanged" and is never sent in the PATCH body.
        password: "",
        role: operator?.role ?? "TENANT_STAFF",
      });
    }
  }, [open, operator, reset]);

  async function onValid(values: OperatorFormValues) {
    try {
      const saved = operator
        ? await apiPatch<OperatorDto>(`/api/operators/${operator.id}`, {
            email: values.email,
            role: values.role,
            // `updateOperatorSchema` is `.partial()` — omitting `password`
            // entirely (not sending an empty string) is what "leave
            // unchanged" means on the wire.
            ...(values.password.length > 0 ? { password: values.password } : {}),
          })
        : await apiPost<OperatorDto>("/api/operators", {
            email: values.email,
            password: values.password,
            role: values.role,
          });
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      setError("email", {
        type: "server",
        message: isApiRequestError(err) ? err.message : "No se pudo guardar el operador.",
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleValidatedSubmit(onValid)} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{operator ? "Editar operador" : "Nuevo operador"}</DialogTitle>
            <DialogDescription>
              Un Operator es un miembro de tu equipo con acceso al panel (nunca un cliente final).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1">
            <label htmlFor="operator-email" className="text-sm font-medium text-ink">
              Email
            </label>
            <input id="operator-email" type="email" className={inputClassName} {...register("email")} />
            {errors.email && (
              <p role="alert" className="text-xs text-status-cancelled">
                {errors.email.message}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="operator-password" className="text-sm font-medium text-ink">
              Contraseña
            </label>
            <input
              id="operator-password"
              type="password"
              autoComplete="new-password"
              placeholder={operator ? "Dejar en blanco para no cambiarla" : "Mínimo 8 caracteres"}
              className={inputClassName}
              {...register("password")}
            />
            {errors.password && (
              <p role="alert" className="text-xs text-status-cancelled">
                {errors.password.message}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="operator-role" className="text-sm font-medium text-ink">
              Rol
            </label>
            <select id="operator-role" className={inputClassName} {...register("role")}>
              <option value="TENANT_ADMIN">Administrador (TENANT_ADMIN)</option>
              <option value="TENANT_STAFF">Personal (TENANT_STAFF)</option>
            </select>
            {errors.role && (
              <p role="alert" className="text-xs text-status-cancelled">
                {errors.role.message}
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
