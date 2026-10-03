"use client";

import Link from "next/link";
import { Section } from "@/components/dashboard/primitives";
import { formatCurrencyAmount } from "@/lib/finanzas-format";
import type { ServiceInsightsDto } from "@/types/service";

/** Sections of the service sheet (Hito 23a) that the resource sheet does not have. Theme tokens only. */

/** Horizontal share bar; the fill is the brand accent. */
function Bar({ fraction }: { fraction: number }) {
  return (
    <span className="h-2 rounded-full bg-muted">
      <span className="block h-2 rounded-full bg-brand-primary" style={{ width: `${Math.min(Math.max(fraction, 0), 1) * 100}%` }} />
    </span>
  );
}

/** "Quién lo presta": resources that delivered the service, most booked first. */
export function ServiceResourceMixList({ mix, currencyCode }: { mix: ServiceInsightsDto["resourceMix"]; currencyCode: string }) {
  return (
    <Section title="Quién lo presta" action={<span className="text-xs text-ink-muted">últimos {mix.windowDays} días</span>}>
      {mix.entries.length === 0 ? (
        <p className="text-sm text-ink-muted">Nadie lo ha prestado en este periodo.</p>
      ) : (
        <ul className="space-y-2.5">
          {mix.entries.map((entry) => (
            <li key={entry.resourceId} className="space-y-1 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <Link
                  href={`/resources/${entry.resourceId}`}
                  className="truncate text-ink underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  title={entry.resourceName}
                >
                  {entry.resourceName}
                </Link>
                <span className="shrink-0 tabular-nums text-ink-muted">
                  {entry.bookingCount} · {formatCurrencyAmount(entry.income, currencyCode)}
                </span>
              </div>
              <span className="grid">
                <Bar fraction={entry.share} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
