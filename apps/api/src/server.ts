import { createApp } from "./app";
import { startBookingReminderJob } from "./services/booking-reminder.service";
import {
  assertProductionJwtSecret,
  assertProductionPlatformApiKey,
  assertProductionBookingLinkSecret,
  isProduction,
  parseTrustProxy,
  SecurityConfigError,
} from "./config/security-config";

const PORT = Number(process.env.PORT ?? 4000);

// Hito 12 M2 (finding S-5): in production refuse to start with a missing,
// short, example or low-variety JWT_SECRET. The message names the rule, never
// the value. Development is unchanged. Runs after the imports above, i.e.
// after Prisma's client has already loaded the local `.env` (dev only; a real
// deployment supplies the variables through the process environment).
//
// Hito 15 (gate 4.3, founder-approved, scoped only to this guard): same
// treatment for `PLATFORM_API_KEY`, which Hito 12 M2 explicitly left
// uncovered (see apps/api/CLAUDE.md). `middleware/platform-auth.ts`'s header
// comparison itself is unchanged — this only refuses to boot with a
// missing/short/example key.
for (const assertGuard of [assertProductionJwtSecret, assertProductionPlatformApiKey, assertProductionBookingLinkSecret]) {
  try {
    assertGuard(process.env);
  } catch (error) {
    if (error instanceof SecurityConfigError) {
      console.error(`[api] FATAL: ${error.message}`);
      process.exit(1);
    }
    throw error;
  }
}

const app = createApp();

// Hito 26c: day-before reminder emails. `BOOKING_REMINDERS_ENABLED=false` turns the job off (e.g. a second API
// process; the per-booking claim already prevents double sends, this only saves the queries).
if (process.env.BOOKING_REMINDERS_ENABLED !== "false") {
  startBookingReminderJob();
}

app.listen(PORT, () => {
  // No PII/secrets here: just the listening port and the proxy hop count.
  console.log(`[api] listening on port ${PORT}`);
  const trustProxy = parseTrustProxy(process.env.TRUST_PROXY);
  console.log(`[api] trust proxy hops: ${trustProxy === false ? "0 (X-Forwarded-For ignored)" : trustProxy}`);
  if (isProduction(process.env) && trustProxy === false) {
    console.warn(
      "[api] WARNING: TRUST_PROXY is not set in production. Behind a reverse proxy or the apps/web rewrite every " +
        "client shares one rate-limit key (public booking and login). See apps/api/CLAUDE.md.",
    );
  }
});
