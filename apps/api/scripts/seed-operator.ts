import { PrismaClient } from "@prisma/client";
import type { OperatorRole } from "@prisma/client";
import { hashPassword } from "../src/utils/password";

/**
 * Cold-start seed script for the very first `Operator` of a tenant
 * (Hito 5). `POST /api/operators` requires an already-authenticated
 * `TENANT_ADMIN` (see `middleware/authorize.ts`), so the first
 * `TENANT_ADMIN` of any tenant cannot be created through the API — it must
 * be inserted directly via Prisma. This script is that mechanism.
 *
 * Usage (from the repo root):
 *
 *   SEED_TENANT_SLUG=acme-salon \
 *   SEED_OPERATOR_EMAIL=admin@acme-salon.example \
 *   SEED_OPERATOR_PASSWORD='at-least-8-chars' \
 *   SEED_OPERATOR_ROLE=TENANT_ADMIN \
 *   npm run seed:operator --workspace=apps/api
 *
 * `SEED_OPERATOR_ROLE` defaults to `TENANT_ADMIN` if omitted. Idempotent:
 * re-running with the same `(tenantSlug, email)` updates the existing
 * operator's password/role instead of failing on the unique constraint,
 * so it can double as a "reset this operator's password" tool in dev.
 *
 * Never logs the email or password — only the created/updated operator's
 * `id`/`role` and the tenant's `slug` (root CLAUDE.md section 4: never log
 * credentials; while `Operator.email` isn't the end-customer PII the
 * constitution's phone-masking rule targets, this script still avoids
 * printing it as a matter of good hygiene).
 */
async function main(): Promise<void> {
  const tenantSlug = process.env.SEED_TENANT_SLUG;
  const email = process.env.SEED_OPERATOR_EMAIL;
  const password = process.env.SEED_OPERATOR_PASSWORD;
  const role = (process.env.SEED_OPERATOR_ROLE ?? "TENANT_ADMIN") as OperatorRole;

  if (!tenantSlug || !email || !password) {
    console.error(
      "Usage: SEED_TENANT_SLUG=<slug> SEED_OPERATOR_EMAIL=<email> SEED_OPERATOR_PASSWORD=<password> " +
        "[SEED_OPERATOR_ROLE=TENANT_ADMIN|TENANT_STAFF] npm run seed:operator --workspace=apps/api",
    );
    process.exitCode = 1;
    return;
  }

  if (role !== "TENANT_ADMIN" && role !== "TENANT_STAFF") {
    console.error("SEED_OPERATOR_ROLE must be 'TENANT_ADMIN' or 'TENANT_STAFF'.");
    process.exitCode = 1;
    return;
  }

  const prisma = new PrismaClient();
  try {
    const tenant = await prisma.tenant.findUnique({ where: { slug: tenantSlug } });
    if (!tenant) {
      console.error(`No tenant found with slug '${tenantSlug}'.`);
      process.exitCode = 1;
      return;
    }

    const passwordHash = await hashPassword(password);
    const operator = await prisma.operator.upsert({
      where: { tenantId_email: { tenantId: tenant.id, email } },
      update: { passwordHash, role, isActive: true },
      create: { tenantId: tenant.id, email, passwordHash, role },
    });

    console.log(`Seeded operator '${operator.id}' (role=${operator.role}) for tenant '${tenant.slug}'.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error("Seed failed:", err instanceof Error ? err.message : "Unknown error");
  process.exitCode = 1;
});
