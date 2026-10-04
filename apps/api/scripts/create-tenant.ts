import { PrismaClient, type Prisma } from "@prisma/client";
import { hashPassword } from "../src/utils/password";
import { isValidEmail, isValidPassword } from "../src/validation/operator.rules";
import {
  DEFAULT_MOOD,
  isReservedSlug,
  isUrlSafeSlug,
  isValidBusinessPhone,
  isValidCurrencyCode,
} from "../src/validation/tenant.rules";

/**
 * Creates a new business (`Tenant`) and its first `TENANT_ADMIN` in one
 * transaction (Hito 26b). Internal tool for onboarding pilot businesses: it
 * replaces calling `POST /api/tenants` with the platform key and then
 * `seed:operator`. Everything else (hours, services, team, website) the admin
 * sets up from the panel, guided by «Primeros pasos» on the home screen.
 *
 * Usage (from the repo root, against the database in `DATABASE_URL`):
 *
 *   TENANT_NAME='Estudio Ejemplo' \
 *   TENANT_SLUG=estudio-ejemplo \
 *   TENANT_WHATSAPP='+34 600 000 000' \
 *   ADMIN_EMAIL=dueno@ejemplo.es \
 *   ADMIN_PASSWORD='temporal-de-8-o-mas' \
 *   [TENANT_TIMEZONE=Europe/Madrid] [TENANT_CURRENCY=EUR] \
 *   npm run tenant:create --workspace=apps/api
 *
 * Starts with neutral colours, Monday to Friday 09:00–18:00 and the
 * Contemporáneo mood. Hand the admin the password by a private channel and
 * ask them to change it in Ajustes > Mi cuenta.
 *
 * Never logs the email, the password or the WhatsApp number (root CLAUDE.md
 * section 4): only ids and the slug. Fails without writing anything if the
 * slug or the email is taken.
 */

const DEFAULT_HOURS: Prisma.InputJsonValue = {
  mon: { open: "09:00", close: "18:00" },
  tue: { open: "09:00", close: "18:00" },
  wed: { open: "09:00", close: "18:00" },
  thu: { open: "09:00", close: "18:00" },
  fri: { open: "09:00", close: "18:00" },
  sat: null,
  sun: null,
};

/** Neutral starting colour; the admin picks the real one in Ajustes. */
const NEUTRAL_COLOR = "#3f3f46";

function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("es-ES", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function main(): Promise<void> {
  const name = process.env.TENANT_NAME?.trim() ?? "";
  const slug = process.env.TENANT_SLUG?.trim() ?? "";
  const whatsappNumber = process.env.TENANT_WHATSAPP?.trim() ?? "";
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase() ?? "";
  const password = process.env.ADMIN_PASSWORD ?? "";
  const timezone = process.env.TENANT_TIMEZONE?.trim() || "Europe/Madrid";
  const currencyCode = process.env.TENANT_CURRENCY?.trim() || "EUR";

  if (!name || !slug || !whatsappNumber || !email || !password) {
    fail(
      "Usage: TENANT_NAME=<name> TENANT_SLUG=<slug> TENANT_WHATSAPP=<phone> ADMIN_EMAIL=<email> ADMIN_PASSWORD=<password> " +
        "[TENANT_TIMEZONE=Europe/Madrid] [TENANT_CURRENCY=EUR] npm run tenant:create --workspace=apps/api",
    );
  }
  if (name.length > 80) fail("TENANT_NAME admits at most 80 characters.");
  if (!isUrlSafeSlug(slug) || isReservedSlug(slug)) {
    fail("TENANT_SLUG must be lowercase letters, digits and single hyphens, and not a reserved panel route.");
  }
  if (!isValidBusinessPhone(whatsappNumber)) fail("TENANT_WHATSAPP must have 6 to 15 digits.");
  if (!isValidEmail(email)) fail("ADMIN_EMAIL is not a valid email address.");
  if (!isValidPassword(password)) fail("ADMIN_PASSWORD must be at least 8 characters.");
  if (!isValidTimezone(timezone)) fail("TENANT_TIMEZONE is not a valid IANA time zone (e.g. Europe/Madrid).");
  if (!isValidCurrencyCode(currencyCode)) fail("TENANT_CURRENCY must be a 3-letter ISO 4217 code (e.g. EUR).");

  const prisma = new PrismaClient();
  try {
    if (await prisma.tenant.findUnique({ where: { slug }, select: { id: true } })) {
      fail(`A business with slug '${slug}' already exists.`);
    }
    const passwordHash = await hashPassword(password);
    const { tenant, operator } = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name,
          slug,
          primaryColor: NEUTRAL_COLOR,
          secondaryColor: NEUTRAL_COLOR,
          timezone,
          currencyCode,
          businessHours: DEFAULT_HOURS,
          whatsappNumber,
          configJson: { mood: DEFAULT_MOOD },
        },
        select: { id: true, slug: true },
      });
      const operator = await tx.operator.create({
        data: { tenantId: tenant.id, email, passwordHash, role: "TENANT_ADMIN" },
        select: { id: true },
      });
      return { tenant, operator };
    });
    console.log(`Created business '${tenant.slug}' (${tenant.id}) with admin operator '${operator.id}'.`);
    console.log(`Panel login: business identifier '${tenant.slug}'. Website: /${tenant.slug}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error("Create failed:", err instanceof Error ? err.message : "Unknown error");
  process.exitCode = 1;
});
