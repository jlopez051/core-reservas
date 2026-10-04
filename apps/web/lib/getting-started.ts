/**
 * «Primeros pasos» on the panel home (Hito 26b): what a new business still has to set up before taking real
 * bookings. Pure: the component (`components/dashboard/getting-started.tsx`) loads the data and renders the steps.
 */

/** Starting colour set by `apps/api/scripts/create-tenant.ts#NEUTRAL_COLOR` (keep in sync by hand). */
export const NEUTRAL_START_COLOR = "#3f3f46";

export type GettingStartedStepId = "profile" | "services" | "team" | "brand" | "legal" | "website" | "booking";

export interface GettingStartedStep {
  id: GettingStartedStepId;
  title: string;
  hint: string;
  href: string;
  done: boolean;
}

export interface GettingStartedInput {
  /** `Tenant.configJson`, untrusted. `onboarding.profileReviewed` is set when the admin saves «Datos del negocio». */
  configJson: unknown;
  logoUrl: string | null;
  primaryColor: string;
  activeServiceCount: number;
  activeResourceCount: number;
  bookingCount: number;
  legal: { legalName: string | null; contactEmail: string | null } | null;
  landingEnabled: boolean;
}

function profileReviewed(configJson: unknown): boolean {
  if (configJson === null || typeof configJson !== "object" || Array.isArray(configJson)) return false;
  const onboarding = (configJson as Record<string, unknown>).onboarding;
  if (onboarding === null || typeof onboarding !== "object" || Array.isArray(onboarding)) return false;
  return (onboarding as Record<string, unknown>).profileReviewed === true;
}

/** The steps in the order a business should do them. */
export function computeGettingStartedSteps(input: GettingStartedInput): GettingStartedStep[] {
  return [
    {
      id: "profile",
      title: "Revisa el nombre y el horario",
      hint: "Es el horario en que tus clientes pueden reservar.",
      href: "/settings#negocio",
      done: profileReviewed(input.configJson),
    },
    {
      id: "services",
      title: "Añade tus servicios",
      hint: "Nombre, duración y precio de lo que ofreces.",
      href: "/services",
      done: input.activeServiceCount > 0,
    },
    {
      id: "team",
      title: "Añade a tu equipo o tus salas",
      hint: "Cada reserva se hace con una persona o un espacio.",
      href: "/team",
      done: input.activeResourceCount > 0,
    },
    {
      id: "brand",
      title: "Pon tu logo o tu color",
      hint: "Se usan en el panel, en tu web y en la página de reservas.",
      href: "/settings#marca",
      done: input.logoUrl !== null || input.primaryColor.toLowerCase() !== NEUTRAL_START_COLOR,
    },
    {
      id: "legal",
      title: "Completa los datos legales",
      hint: "Razón social y email de contacto para el aviso de privacidad.",
      href: "/settings#legal",
      done: Boolean(input.legal?.legalName?.trim()) && Boolean(input.legal?.contactEmail?.trim()),
    },
    {
      id: "website",
      title: "Publica tu web",
      hint: "Textos, fotos y contacto de tu página pública.",
      href: "/settings/landing",
      done: input.landingEnabled,
    },
    {
      id: "booking",
      title: "Haz una reserva de prueba",
      hint: "Desde tu web o con «Nueva reserva» en este panel.",
      href: "/",
      done: input.bookingCount > 0,
    },
  ];
}
