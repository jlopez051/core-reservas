import type { PrivacyController, PrivacySection } from "@/lib/privacy-policy";

/**
 * Legal notice of the business's website (Hito 24a, "aviso legal", LSSI art. 10 in Spain): who owns the site
 * and the terms of using it. Built from the same identity as the privacy notice
 * (`lib/privacy-policy.ts#getPrivacyController`: "Datos legales" in Ajustes, else the landing's contact).
 *
 * TEMPLATE PENDING LEGAL REVIEW: Developers' working text, not signed off by a lawyer or by Marketing. The
 * booking software is never named (white label). Never invents data: a missing tax id or address is left out.
 */

/** Path of the legal notice for a tenant. */
export function legalNoticeHref(slug: string): string {
  return `/${encodeURIComponent(slug)}/aviso-legal`;
}

/** Owner data, one line per item, only the ones the business filled in. */
export function legalOwnerLines(owner: PrivacyController, phone: string | null): string[] {
  return [
    `Titular: ${owner.name}`,
    owner.taxId ? `NIF: ${owner.taxId}` : null,
    owner.address ? `Domicilio: ${owner.address}` : null,
    owner.contactEmail ? `Email: ${owner.contactEmail}` : null,
    phone ? `Teléfono: ${phone}` : null,
  ].filter((line): line is string => line !== null);
}

/** The notice after the owner block, in reading order. `tradeName` is the name customers know the business by. */
export function buildLegalNoticeSections(owner: PrivacyController, tradeName: string): PrivacySection[] {
  return [
    {
      title: "Para qué sirve esta web",
      paragraphs: [
        `Informar de los servicios de ${tradeName} y permitir solicitar una reserva. La reserva solo queda hecha cuando ${tradeName} la confirma.`,
      ],
    },
    {
      title: "Contenidos",
      paragraphs: [
        `Los textos, fotos, logotipos y demás contenidos de esta web son de ${owner.name} o de quien le ha dado permiso para usarlos. No se pueden copiar ni reutilizar sin su autorización.`,
      ],
    },
    {
      title: "Responsabilidad",
      paragraphs: [
        `${tradeName} mantiene al día la información de esta web (servicios, precios y horario), pero puede cambiar sin previo aviso. Lo que vale es lo que se acuerda con ${tradeName} al confirmar cada reserva.`,
        `Los enlaces a otras webs (redes sociales, mapas) llevan a páginas que ${tradeName} no controla y de cuyo contenido no responde.`,
      ],
    },
    {
      title: "Datos personales",
      paragraphs: ["Cómo se tratan los datos que das al solicitar una reserva se explica en la página de privacidad."],
    },
    {
      title: "Legislación aplicable",
      paragraphs: [`Este aviso se rige por la legislación del país donde ${owner.name} tiene su domicilio.`],
    },
  ];
}
