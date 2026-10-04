"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { apiGet } from "@/lib/api-client";
import { computeGettingStartedSteps } from "@/lib/getting-started";

interface TenantForSteps {
  configJson: unknown;
  logoUrl: string | null;
  primaryColor: string;
}

interface LoadedSources {
  tenant: TenantForSteps;
  legal: { legalName: string | null; contactEmail: string | null } | null;
  landingEnabled: boolean;
}

const HIDDEN_KEY_PREFIX = "core-reservas:getting-started-hidden:";

function readHidden(tenantId: string): boolean {
  try {
    return window.localStorage.getItem(HIDDEN_KEY_PREFIX + tenantId) === "1";
  } catch {
    return false;
  }
}

function writeHidden(tenantId: string): void {
  try {
    window.localStorage.setItem(HIDDEN_KEY_PREFIX + tenantId, "1");
  } catch {
    // Storage blocked (private window): the card simply comes back on the next visit.
  }
}

/**
 * «Primeros pasos» card on the panel home (Hito 26b), `TENANT_ADMIN` only (the page decides). Lists what a new
 * business still has to set up (`lib/getting-started.ts`) with a link to each screen. Counts of services,
 * resources and bookings come from the page, which already loaded them; the tenant, legal data and website state
 * are read here. Disappears once every step is done; «Ocultar» hides it on this device only.
 */
export function GettingStarted({
  tenantId,
  activeServiceCount,
  activeResourceCount,
  bookingCount,
}: {
  tenantId: string;
  activeServiceCount: number;
  activeResourceCount: number;
  bookingCount: number;
}) {
  const [sources, setSources] = useState<LoadedSources | null>(null);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [tenant, legal, landing] = await Promise.all([
          apiGet<TenantForSteps>(`/api/tenants/${tenantId}`),
          apiGet<{ legalName: string | null; contactEmail: string | null }>(`/api/tenants/${tenantId}/legal`).catch(() => null),
          apiGet<{ enabled: boolean }>(`/api/tenants/${tenantId}/landing`).catch(() => null),
        ]);
        if (!cancelled) {
          setHidden(readHidden(tenantId));
          setSources({ tenant, legal, landingEnabled: landing?.enabled === true });
        }
      } catch {
        // Without the tenant the card cannot say anything true: it stays hidden.
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [tenantId]);

  const steps = useMemo(
    () =>
      sources
        ? computeGettingStartedSteps({
            configJson: sources.tenant.configJson,
            logoUrl: sources.tenant.logoUrl,
            primaryColor: sources.tenant.primaryColor,
            activeServiceCount,
            activeResourceCount,
            bookingCount,
            legal: sources.legal,
            landingEnabled: sources.landingEnabled,
          })
        : null,
    [sources, activeServiceCount, activeResourceCount, bookingCount],
  );

  if (!steps || hidden) return null;
  const doneCount = steps.filter((step) => step.done).length;
  if (doneCount === steps.length) return null;

  return (
    <section aria-labelledby="getting-started-title" className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="getting-started-title" className="text-sm font-semibold text-ink">
            Primeros pasos
          </h2>
          <p className="text-xs text-ink-muted">
            {doneCount} de {steps.length} hechos. Con todo listo, tu negocio puede recibir reservas reales.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            writeHidden(tenantId);
            setHidden(true);
          }}
        >
          Ocultar
        </Button>
      </div>
      <ol className="grid gap-2 sm:grid-cols-2">
        {steps.map((step) => (
          <li key={step.id}>
            <Link
              href={step.href}
              className="flex items-start gap-3 rounded-md border border-border p-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                aria-hidden="true"
                className={
                  step.done
                    ? "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground"
                    : "mt-0.5 size-5 shrink-0 rounded-full border border-border"
                }
              >
                {step.done ? "✓" : null}
              </span>
              <span className="min-w-0">
                <span className={step.done ? "block text-sm text-ink-muted line-through" : "block text-sm font-medium text-ink"}>
                  {step.title}
                </span>
                <span className="block text-xs text-ink-muted">
                  {step.done ? "Hecho" : step.hint}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
