import { Resend } from "resend";

/**
 * Shared Resend client singleton (Hito 8, Fase 4). This is the only module
 * allowed to import the `resend` package directly — `notification.service.ts`
 * depends on this module, never on `resend` itself — same "one module owns
 * the external SDK" pattern as `repositories/prisma-client.ts` (only module
 * allowed to import `@prisma/client`) and `repositories/README.md`.
 *
 * Reads `RESEND_API_KEY` from `process.env` at import time. Deliberately
 * falls back to an empty string rather than throwing when the env var is
 * unset/a placeholder: this module must never crash server startup over a
 * missing email credential (Fase 4 is best-effort, non-blocking — see
 * `services/notification.service.ts`). An empty/invalid key makes every
 * `resendClient.emails.send(...)` call fail with an authentication error at
 * SEND time, which `notification.service.ts` already catches — this is the
 * exact "no real RESEND_API_KEY yet" scenario documented in
 * `docs/hitos/08f_fase4_email_notification.md`.
 *
 * NEVER log `process.env.RESEND_API_KEY` (root CLAUDE.md, section 4:
 * secrets are never printed to console or logs).
 */
export const resendClient = new Resend(process.env.RESEND_API_KEY ?? "");
