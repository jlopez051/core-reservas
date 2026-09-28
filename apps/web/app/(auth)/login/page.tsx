"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { getLoginErrorMessage } from "@/lib/login-error-copy";

/**
 * Mirrors `apps/api/src/schemas/auth.schema.ts#loginSchema` field-for-field
 * (`tenantSlug`, `email`, `password`) — client-side pre-validation only,
 * for UX (fail fast, no round-trip for an obviously empty field). The
 * server re-validates independently and is the actual source of truth;
 * this schema is never trusted on its own.
 */
const loginFormSchema = z.object({
  tenantSlug: z.string().min(1, "El identificador del negocio es obligatorio."),
  email: z.string().min(1, "El email es obligatorio."),
  password: z.string().min(1, "La contraseña es obligatoria."),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

/**
 * `POST /api/auth/login` — a relative URL, so (thanks to the
 * `next.config.ts` rewrite) the browser sees this as same-origin
 * (`localhost:3000`), and the `httpOnly` session cookie `apps/api` sets
 * flows straight into the browser's cookie jar with zero extra CORS/
 * cross-site-cookie configuration.
 *
 * Copy (Hito 12, M3, `docs/hitos/11b_pulido_marketing.md`): no "Tenant"/"Operator"
 * jargon and no niche placeholder ("acme-salon"); a `429` from the M2 login rate
 * limit gets its own message (`lib/login-error-copy.ts`). Wording signed off by
 * Marketing, unchanged (Hito 13, `docs/hitos/13b_copy_signoff.md`) — was flagged
 * "sin firma de Marketing" in `docs/hitos/12c_m3_emails_operator.md`. No password
 * recovery flow (out of scope).
 *
 * Any other failure (unknown tenant, unknown email, wrong password, inactive
 * tenant/operator) is shown as the SAME generic message — mirroring
 * `apps/api`'s own "never reveal which check failed" rule (root CLAUDE.md
 * section 4).
 */
export default function LoginPage() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    defaultValues: { tenantSlug: "", email: "", password: "" },
  });

  async function onSubmit(values: LoginFormValues) {
    setServerError(null);

    const parsed = loginFormSchema.safeParse(values);
    if (!parsed.success) {
      setServerError("Revisa los datos introducidos.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      if (!res.ok) {
        // 429 = the login rate limit (Hito 12, M2): its own message; everything else is the
        // same generic text (`lib/login-error-copy.ts`). Neither reveals whether the account exists.
        setServerError(getLoginErrorMessage(res.status));
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setServerError("No se pudo contactar con el servidor. Inténtalo de nuevo.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-surface p-6">
      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="w-full max-w-sm space-y-4 rounded-lg border border-border bg-card p-6 shadow-sm"
      >
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-ink">Core Reservas</h1>
          <p className="text-sm text-ink-muted">Accede al panel de tu negocio.</p>
        </div>

        <Field
          label="Identificador de tu negocio"
          htmlFor="tenantSlug"
          hint="Es la última parte de tu enlace de reservas."
          error={errors.tenantSlug?.message}
        >
          <input
            id="tenantSlug"
            aria-describedby="tenantSlug-hint"
            type="text"
            autoComplete="organization"
            placeholder="mi-negocio"
            className={inputClassName}
            {...register("tenantSlug")}
          />
        </Field>

        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="nombre@ejemplo.com"
            className={inputClassName}
            {...register("email")}
          />
        </Field>

        <Field label="Contraseña" htmlFor="password" error={errors.password?.message}>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            className={inputClassName}
            {...register("password")}
          />
        </Field>

        {serverError && (
          <p role="alert" className="text-sm text-status-cancelled">
            {serverError}
          </p>
        )}

        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? "Entrando…" : "Entrar"}
        </Button>
      </form>
    </div>
  );
}

const inputClassName =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  /** Short helper text under the input, rendered with id `${htmlFor}-hint` (the caller's input
   * points at it with `aria-describedby`). */
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${htmlFor}-hint`} className="text-xs text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-status-cancelled">
          {error}
        </p>
      )}
    </div>
  );
}
