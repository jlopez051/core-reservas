import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FOCUS_OUTLINE, PAGE_CONTAINER } from "@/components/public/styles";
import { getPublicTenant } from "@/lib/public-api";
import { copy } from "@/lib/public-copy";
import { buildLegalNoticeSections, legalOwnerLines } from "@/lib/legal-notice";
import { getPrivacyController, privacyHref } from "@/lib/privacy-policy";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  robots: { index: false, follow: true },
};

/**
 * `/{slug}/aviso-legal` — legal notice of the business's website (Hito 24a, LSSI art. 10). Same frame and data
 * as `/{slug}/privacidad`: built only from the public tenant DTO, text is a template pending legal review
 * (`lib/legal-notice.ts`). Linked from the landing footer.
 */
export default async function LegalNoticePage({ params }: PageProps<"/[slug]/aviso-legal">) {
  const { slug } = await params;
  const tenant = await getPublicTenant(slug);
  if (!tenant) {
    notFound();
  }

  const owner = getPrivacyController(tenant);
  const sections = buildLegalNoticeSections(owner, tenant.name);
  const linkClass = cn("font-medium text-ink underline underline-offset-2 hover:text-ink", FOCUS_OUTLINE);

  return (
    <main className={cn(PAGE_CONTAINER, "py-8 lg:py-12")}>
      <article className="mx-auto max-w-[640px] rounded-md border border-border bg-surface p-5 sm:p-8">
        <Link href={`/${encodeURIComponent(tenant.slug)}`} className={cn("text-sm text-ink-muted", linkClass)}>
          {copy("privacy.back")}
        </Link>
        <h1 className="mood-heading mt-4 text-2xl font-semibold text-ink">{copy("legal.title")}</h1>
        <p className="mt-2 text-sm text-ink-muted">{copy("legal.intro")}</p>
        <ul className="mt-6 space-y-1 text-sm leading-6 text-ink">
          {legalOwnerLines(owner, tenant.landing?.contact.phone ?? null).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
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
        <p className="mt-6 text-sm">
          <Link href={privacyHref(tenant.slug)} className={linkClass}>
            {copy("privacy.link")}
          </Link>
        </p>
      </article>
    </main>
  );
}
