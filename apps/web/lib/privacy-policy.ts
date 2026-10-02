import type { PublicTenantDto } from "@/types/public";

/**
 * Data-protection information of the public portal (Hito 22a, RGPD art. 13).
 *
 * The business (`Tenant`) is the data controller of its customers' data; the
 * booking software is a processor and is never named (white label). Text is a
 * TEMPLATE PENDING LEGAL REVIEW: Developers' working text, not signed off by a
 * lawyer or by Marketing. Kept out of `public-copy.ts` because it is a long
 * document, not interface copy.
 */

export interface PrivacyController {
  /** Registered name if set, otherwise the business's trade name. */
  name: string;
  taxId: string | null;
  address: string | null;
  /** Where to send data-protection requests, or `null` when the business gave none. */
  contactEmail: string | null;
}

/**
 * Resolves who the controller is and how to reach them, falling back to the
 * published landing's contact block when the legal fields are empty.
 */
export function getPrivacyController(tenant: PublicTenantDto): PrivacyController {
  const contact = tenant.landing?.contact ?? null;
  return {
    name: tenant.legal.legalName ?? tenant.name,
    taxId: tenant.legal.taxId,
    address: tenant.legal.address ?? contact?.address ?? null,
    contactEmail: tenant.legal.contactEmail ?? contact?.email ?? null,
  };
}

export interface PrivacySection {
  title: string;
  paragraphs: string[];
}

/** Path of the full notice for a tenant. */
export function privacyHref(slug: string): string {
  return `/${encodeURIComponent(slug)}/privacidad`;
}

/** Full notice, in reading order. `tradeName` is the name customers know the business by. */
export function buildPrivacySections(controller: PrivacyController, tradeName: string): PrivacySection[] {
  const identity = [controller.name, controller.taxId ? `NIF ${controller.taxId}` : null, controller.address]
    .filter((part): part is string => part !== null)
    .join(" · ");
  const howToContact = controller.contactEmail
    ? `escribiendo a ${controller.contactEmail}`
    : `contactando con ${tradeName} por sus canales habituales`;

  return [
    {
      title: "Quién trata tus datos",
      paragraphs: [
        endSentence(`El responsable del tratamiento es ${identity}`),
        `Para cualquier cuestión sobre tus datos puedes dirigirte a ${tradeName} ${howToContact}.`,
      ],
    },
    {
      title: "Qué datos tratamos",
      paragraphs: [
        "Los que escribes al solicitar una reserva: nombre, teléfono y, si lo das, email. También los datos de tus reservas (servicio, fecha, hora y estado) y las notas internas que el negocio añada para atenderte.",
      ],
    },
    {
      title: "Para qué los usamos",
      paragraphs: [
        "Para gestionar tus reservas: registrarlas, confirmarlas o cancelarlas y avisarte de cualquier cambio. La base legal es la aplicación de medidas precontractuales y la prestación del servicio que solicitas (art. 6.1.b del RGPD).",
        "Solo si marcas la casilla correspondiente, para enviarte novedades y ofertas del negocio. La base legal es tu consentimiento (art. 6.1.a del RGPD), que puedes retirar en cualquier momento.",
      ],
    },
    {
      title: "Cuánto tiempo los guardamos",
      paragraphs: [
        "Mientras seas cliente y, después, durante los plazos que exija la ley. Puedes pedir que se borren antes en cualquier momento; el historial de reservas se conserva sin datos que te identifiquen.",
      ],
    },
    {
      title: "Quién más puede verlos",
      paragraphs: [
        "No se ceden a terceros. Los tratan, por cuenta del negocio y con contrato de encargo, los proveedores del software de reservas, del alojamiento de datos y del envío de emails. Si alguno trata datos fuera del Espacio Económico Europeo, lo hace con las garantías que exige el RGPD.",
      ],
    },
    {
      title: "Tus derechos",
      paragraphs: [
        `Puedes acceder a tus datos, corregirlos, pedir que se borren, oponerte a su uso o limitarlo, solicitar una copia para llevarla a otro proveedor y retirar tu consentimiento, ${howToContact}.`,
        "Si crees que no se han respetado tus derechos, puedes reclamar ante la autoridad de protección de datos de tu país (en España, la Agencia Española de Protección de Datos, aepd.es).",
      ],
    },
  ];
}

/** Adds the closing full stop unless the text already ends with one (e.g. "Acme S.L."). */
function endSentence(text: string): string {
  return text.endsWith(".") ? text : `${text}.`;
}
