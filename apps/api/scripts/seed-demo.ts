import { Prisma, PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/utils/password";
import { landingConfigSchema } from "../src/schemas/landing.schema";
import { tenantClosuresSchema } from "../src/schemas/closures.schema";
import { tenantLegalSchema } from "../src/schemas/legal.schema";
import {
  DEMO_BUSINESS,
  DEMO_LANDING_TEXT,
  DEMO_PHOTOS,
  DEMO_PRODUCTS,
  DEMO_SERVICES,
  DEMO_SLUG,
  DEMO_STAFF,
  DEMO_TAGS,
} from "./demo/demo-content";
import { buildDemoHistory, type DemoHistory } from "./demo/demo-history";

/**
 * Seeds "Estudio Olivo", a fictional hair and beauty salon with six months of
 * history, to show the product with believable data (bookings, Finanzas, CRM,
 * public website). See `docs/demo.md`.
 *
 * Usage (from the repo root, against the LOCAL Docker database):
 *
 *   npm run seed:demo --workspace=apps/api
 *   DEMO_RESET=1 npm run seed:demo --workspace=apps/api   # rebuild it from scratch
 *
 * Options (environment variables):
 * - `DEMO_RESET=1`: if the demo tenant already exists, deletes ONLY its rows
 *   (slug `estudio-olivo`) and builds it again. Without it, an existing demo
 *   tenant is left untouched and the script stops.
 * - `DEMO_PHOTOS=off`: no external photo URLs (Unsplash); the website uses
 *   its no-photo layout.
 * - `DEMO_OPERATOR_PASSWORD`: password of the two demo logins. Defaults to a
 *   local-only value documented in `docs/demo.md`; required when
 *   `DEMO_ALLOW_REMOTE=1`.
 * - `DEMO_ALLOW_REMOTE=1`: allow a database that is not on this machine.
 *   Off by default so the demo never lands in Supabase by accident.
 *
 * Never logs customer data, emails or the password: only counts.
 */

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "db", "host.docker.internal"]);
const LOCAL_DEFAULT_PASSWORD = "olivo-demo-2026";

function fail(message: string): never {
  throw new Error(message);
}

function databaseHost(): string {
  const raw = process.env.DATABASE_URL ?? fail("DATABASE_URL is not set.");
  try {
    return new URL(raw).hostname;
  } catch {
    return fail("DATABASE_URL is not a valid URL.");
  }
}

function photo(url: string): string | null {
  return process.env.DEMO_PHOTOS === "off" ? null : url;
}

function decimal(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value.toFixed(2));
}

/** `configJson.landing`, validated with the same schema the API uses before it is stored. */
function buildLanding(resourceIds: Map<string, string>, serviceIds: Map<string, string>, announcementEndsOn: string): unknown {
  const withPhotos = process.env.DEMO_PHOTOS !== "off";
  const text = DEMO_LANDING_TEXT;
  const landing = {
    enabled: true,
    sections: [
      { id: "services", visible: true },
      { id: "highlights", visible: true },
      { id: "about", visible: true },
      { id: "team", visible: true },
      { id: "products", visible: true },
      { id: "gallery", visible: withPhotos },
      { id: "testimonials", visible: true },
      { id: "hours", visible: true },
      { id: "faq", visible: true },
      { id: "contact", visible: true },
    ],
    hero: { headline: text.headline, subheadline: text.subheadline },
    about: { text: text.about, imageUrl: photo(DEMO_PHOTOS.about) },
    gallery: withPhotos ? DEMO_PHOTOS.gallery.map((item) => ({ ...item })) : [],
    contact: {
      address: text.address,
      mapsUrl: text.mapsUrl,
      phone: text.phone,
      whatsapp: text.whatsapp,
      email: text.email,
      social: text.social.map((item) => ({ ...item })),
    },
    faq: text.faq.map((item) => ({ ...item })),
    seo: { description: text.seo },
    highlights: text.highlights.map((item) => ({ ...item })),
    serviceDescriptions: DEMO_SERVICES.map((service) => ({
      serviceId: serviceIds.get(service.key) ?? fail(`missing service ${service.key}`),
      text: service.shortText,
    })),
    teamProfiles: DEMO_STAFF.map((staff) => ({
      resourceId: resourceIds.get(staff.key) ?? fail(`missing resource ${staff.key}`),
      role: staff.role,
      photoUrl: photo(staff.photo),
      bio: staff.bio,
    })),
    testimonials: text.testimonials.map((item) => ({ ...item })),
    wording: {
      bookLabel: "Pedir cita",
      sectionTitles: [
        { id: "services", title: "Servicios" },
        { id: "team", title: "Equipo" },
        { id: "products", title: "Productos" },
        { id: "testimonials", title: "Opiniones" },
      ],
    },
    design: {
      fontPair: "mood",
      hero: withPhotos ? "cover" : "masthead",
      servicesLayout: "menu",
      teamLayout: "portraits",
      sectionTones: [
        { id: "highlights", tone: "tint" },
        { id: "testimonials", tone: "inverse" },
        { id: "faq", tone: "tint" },
      ],
    },
    announcement: { text: text.announcement, endsOn: announcementEndsOn },
    heroActions: { primary: "book", secondary: "whatsapp", showNextSlot: true },
    pages: text.pages.map((page) => ({ ...page })),
  };
  return landingConfigSchema.parse(landing);
}

async function deleteDemoTenant(prisma: PrismaClient, tenantId: string): Promise<void> {
  await prisma.$transaction([
    prisma.userCommunication.deleteMany({ where: { tenantId } }),
    prisma.productSale.deleteMany({ where: { tenantId } }),
    prisma.userTag.deleteMany({ where: { user: { tenantId } } }),
    prisma.userNote.deleteMany({ where: { tenantId } }),
    prisma.tag.deleteMany({ where: { tenantId } }),
    prisma.booking.deleteMany({ where: { tenantId } }),
    prisma.resourceTimeOff.deleteMany({ where: { tenantId } }),
    prisma.operator.deleteMany({ where: { tenantId } }),
    prisma.resourceService.deleteMany({ where: { resource: { tenantId } } }),
    prisma.product.deleteMany({ where: { tenantId } }),
    prisma.resource.deleteMany({ where: { tenantId } }),
    prisma.service.deleteMany({ where: { tenantId } }),
    prisma.user.deleteMany({ where: { tenantId } }),
    prisma.tenant.delete({ where: { id: tenantId } }),
  ]);
}

async function createMany<T>(rows: T[], insert: (chunk: T[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < rows.length; i += 1000) {
    await insert(rows.slice(i, i + 1000));
  }
}

async function seed(prisma: PrismaClient, history: DemoHistory, password: string, now: Date): Promise<void> {
  const announcementEndsOn = new Date(now.getTime() + 30 * 86_400_000).toISOString().slice(0, 10);
  const closures = tenantClosuresSchema.parse({ closures: history.closures }).closures;
  const legal = tenantLegalSchema.parse(DEMO_BUSINESS.legal);

  const tenant = await prisma.tenant.create({
    data: {
      name: DEMO_BUSINESS.name,
      slug: DEMO_SLUG,
      coverImageUrl: photo(DEMO_PHOTOS.cover),
      primaryColor: DEMO_BUSINESS.primaryColor,
      secondaryColor: DEMO_BUSINESS.secondaryColor,
      timezone: DEMO_BUSINESS.timezone,
      currencyCode: DEMO_BUSINESS.currencyCode,
      businessHours: DEMO_BUSINESS.businessHours,
      whatsappNumber: DEMO_BUSINESS.whatsappNumber,
      createdAt: new Date(now.getTime() - 400 * 86_400_000),
      configJson: {},
    },
  });
  const tenantId = tenant.id;

  const resourceIds = new Map<string, string>();
  for (const staff of DEMO_STAFF) {
    const resource = await prisma.resource.create({
      data: {
        tenantId,
        name: staff.name,
        kind: staff.kind,
        workingHours: staff.workingHours ?? Prisma.DbNull,
        createdAt: tenant.createdAt,
      },
    });
    resourceIds.set(staff.key, resource.id);
  }

  const serviceIds = new Map<string, string>();
  for (const service of DEMO_SERVICES) {
    const row = await prisma.service.create({
      data: {
        tenantId,
        name: service.name,
        durationMin: service.durationMin,
        price: decimal(service.price),
        description: service.description,
        imageUrl: service.photo === null ? null : photo(service.photo),
        createdAt: tenant.createdAt,
      },
    });
    serviceIds.set(service.key, row.id);
  }
  await prisma.resourceService.createMany({
    data: DEMO_SERVICES.flatMap((service) =>
      service.staff.map((staffKey) => ({
        resourceId: resourceIds.get(staffKey) ?? fail(`missing resource ${staffKey}`),
        serviceId: serviceIds.get(service.key) ?? fail(`missing service ${service.key}`),
      })),
    ),
  });

  const passwordHash = await hashPassword(password);
  const operatorIds = new Map<string, string>();
  for (const staff of DEMO_STAFF) {
    if (staff.operator === null) continue;
    const operator = await prisma.operator.create({
      data: {
        tenantId,
        email: staff.operator.email,
        passwordHash,
        role: staff.operator.role,
        displayName: staff.operator.displayName,
        resourceId: resourceIds.get(staff.key) ?? null,
        createdAt: tenant.createdAt,
      },
    });
    operatorIds.set(staff.key, operator.id);
  }
  const operatorId = (key: string): string => operatorIds.get(key) ?? fail(`missing operator ${key}`);

  const productIds = new Map<string, string>();
  for (const product of DEMO_PRODUCTS) {
    const row = await prisma.product.create({
      data: {
        tenantId,
        name: product.name,
        description: product.description,
        price: decimal(product.price),
        imageUrl: photo(product.photo),
        createdAt: new Date(now.getTime() - 200 * 86_400_000),
      },
    });
    productIds.set(product.key, row.id);
  }

  await prisma.resourceTimeOff.createMany({
    data: history.timeOffs.map((off) => ({
      tenantId,
      resourceId: resourceIds.get(off.resourceKey) ?? fail(`missing resource ${off.resourceKey}`),
      startTime: off.startTime,
      endTime: off.endTime,
      reason: off.reason,
    })),
  });

  await createMany(history.users, (chunk) => prisma.user.createMany({ data: chunk.map((user) => ({ ...user, tenantId })) }));

  await createMany(history.bookings, (chunk) =>
    prisma.booking.createMany({
      data: chunk.map((booking) => ({
        id: booking.id,
        tenantId,
        userId: booking.userId,
        resourceId: resourceIds.get(booking.resourceKey) ?? fail(`missing resource ${booking.resourceKey}`),
        serviceId: serviceIds.get(booking.serviceKey) ?? fail(`missing service ${booking.serviceKey}`),
        startTime: booking.startTime,
        endTime: booking.endTime,
        status: booking.status,
        priceAtBooking: decimal(booking.priceAtBooking),
        createdAt: booking.createdAt,
      })),
    }),
  );

  await createMany(history.sales, (chunk) =>
    prisma.productSale.createMany({
      data: chunk.map((sale) => ({
        id: sale.id,
        tenantId,
        productId: productIds.get(sale.productKey) ?? fail(`missing product ${sale.productKey}`),
        quantity: sale.quantity,
        unitPrice: decimal(sale.unitPrice),
        soldAt: sale.soldAt,
        userId: sale.userId,
        bookingId: sale.bookingId,
        operatorId: operatorId(sale.operatorKey),
        voidedAt: sale.voidedAt,
        createdAt: sale.soldAt,
      })),
    }),
  );

  await prisma.userNote.createMany({
    data: history.notes.map((note) => ({
      tenantId,
      userId: note.userId,
      operatorId: operatorId(note.operatorKey),
      body: note.body,
      createdAt: note.createdAt,
    })),
  });

  const tagIds = new Map<string, string>();
  for (const tag of DEMO_TAGS) {
    const row = await prisma.tag.create({ data: { tenantId, name: tag.name, colorKey: tag.colorKey, createdAt: tenant.createdAt } });
    tagIds.set(tag.key, row.id);
  }
  await prisma.userTag.createMany({
    data: history.userTags.map((item) => ({ userId: item.userId, tagId: tagIds.get(item.tagKey) ?? fail(`missing tag ${item.tagKey}`) })),
  });

  await createMany(history.communications, (chunk) =>
    prisma.userCommunication.createMany({
      data: chunk.map((row) => ({
        tenantId,
        userId: row.userId,
        bookingId: row.bookingId,
        channel: "EMAIL" as const,
        kind: row.kind,
        status: "SENT" as const,
        createdAt: row.createdAt,
      })),
    }),
  );

  await prisma.tenant.update({
    where: { id: tenantId },
    data: {
      configJson: {
        mood: DEMO_BUSINESS.mood,
        theme: { dashboardBackground: null, siteBackground: DEMO_BUSINESS.siteBackground },
        monthlyRevenueGoal: history.monthlyRevenueGoal,
        legal,
        closures,
        landing: buildLanding(resourceIds, serviceIds, announcementEndsOn),
      } as Prisma.InputJsonObject,
    },
  });
}

async function main(): Promise<void> {
  const host = databaseHost();
  const allowRemote = process.env.DEMO_ALLOW_REMOTE === "1";
  if (!LOCAL_HOSTS.has(host) && !allowRemote) {
    fail("The database is not local. The demo only goes to the local Docker database (set DEMO_ALLOW_REMOTE=1 to override).");
  }
  const password = process.env.DEMO_OPERATOR_PASSWORD ?? (allowRemote ? fail("DEMO_OPERATOR_PASSWORD is required with DEMO_ALLOW_REMOTE=1.") : LOCAL_DEFAULT_PASSWORD);
  if (password.length < 8) fail("DEMO_OPERATOR_PASSWORD must be at least 8 characters.");

  const prisma = new PrismaClient();
  try {
    const existing = await prisma.tenant.findUnique({ where: { slug: DEMO_SLUG } });
    if (existing !== null) {
      if (process.env.DEMO_RESET !== "1") {
        console.log(`The demo tenant '${DEMO_SLUG}' already exists. Run with DEMO_RESET=1 to delete it and build it again.`);
        return;
      }
      await deleteDemoTenant(prisma, existing.id);
      console.log(`Deleted the previous demo tenant '${DEMO_SLUG}'.`);
    }

    const now = new Date();
    const history = buildDemoHistory(now);
    await seed(prisma, history, password, now);

    const count = (status: string): number => history.bookings.filter((booking) => booking.status === status).length;
    console.log(`Seeded demo tenant '${DEMO_SLUG}':`);
    console.log(`  customers ${history.users.length}, bookings ${history.bookings.length} (completed ${count("COMPLETED")}, upcoming ${count("CONFIRMED") + count("PENDING")}, cancelled ${count("CANCELLED")}, no-show ${count("NO_SHOW")})`);
    console.log(`  product sales ${history.sales.length}, notes ${history.notes.length}, tags ${history.userTags.length}, closures ${history.closures.length}, monthly goal ${history.monthlyRevenueGoal}`);
    console.log(`  website: /${DEMO_SLUG} · panel login: tenant '${DEMO_SLUG}', see docs/demo.md`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error("Demo seed failed:", err instanceof Error ? err.message : "Unknown error");
  process.exitCode = 1;
});
