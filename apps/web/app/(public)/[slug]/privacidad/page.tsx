import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FOCUS_OUTLINE, PAGE_CONTAINER } from "@/components/public/styles";
import { getPublicTenant } from "@/lib/public-api";
import { copy } from "@/lib/public-copy";
import { buildPrivacySections, getPrivacyController } from "@/lib/privacy-policy";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  robots: { index: false, follow: true },
};

/**
 * `/{slug}/privacidad` — full data-protection notice of the business (Hito 22a, RGPD art. 13).
 * Server Component built only from the public tenant DTO; the text is a template pending legal
 * review (`lib/privacy-policy.ts`). Linked from Paso 3 of the funnel and from the landing footer.
 */
export default async function PrivacyPage({ params }: PageProps<"/[slug]/privacidad">) {
  const { slug } = await params;
  const tenant = await getPublicTenant(slug);
  if (!tenant) {
    notFound();
  }

  const sections = buildPrivacySections(getPrivacyController(tenant), tenant.name);

  return (
    <main className={cn(PAGE_CONTAINER, "py-8 lg:py-12")}>
      <article className="mx-auto max-w-[640px] rounded-md border border-border bg-surface p-5 sm:p-8">
        <Link
          href={`/${encodeURIComponent(tenant.slug)}`}
          className={cn("text-sm font-medium text-ink-muted underline underline-offset-2 hover:text-ink", FOCUS_OUTLINE)}
        >
          {copy("privacy.back")}
        </Link>
        <h1 className="mood-heading mt-4 text-2xl font-semibold text-ink">{copy("privacy.title")}</h1>
        <p className="mt-2 text-sm text-ink-muted">{copy("privacy.intro", { tenantName: tenant.name })}</p>
        {sections.map((section) => (
          <section key={section.title} className="mt-6">
            <h2 className="mood-heading text-base font-semibold text-ink">{section.title}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="mt-2 text-sm leading-6 text-ink">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </article>
    </main>
  );
}
