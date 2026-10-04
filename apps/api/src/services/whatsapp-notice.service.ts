import { CommunicationChannel, CommunicationStatus, type CommunicationKind } from "@prisma/client";
import type { WhatsAppConfig } from "../config/whatsapp-config";
import type { CommunicationLogInput } from "../repositories/communication.repository";
import { isWhatsAppReady, readWhatsAppSettings } from "../schemas/whatsapp.schema";
import { hasWhatsAppConsent, toWhatsAppRecipient } from "../validation/whatsapp.rules";
import { maskPhoneNumber } from "../utils/pii";
import { QUEUE_FULL, type SendQueue } from "../infrastructure/whatsapp/send-queue";
import type { SendTemplateInput, WhatsAppResult } from "../infrastructure/whatsapp/whatsapp-client";
import {
  buildTemplateParameters,
  WHATSAPP_TEMPLATES,
  type WhatsAppNoticeData,
  type WhatsAppTemplateKey,
} from "../infrastructure/whatsapp/whatsapp-templates";

/** One WhatsApp notice to a customer (WhatsApp fase 1, PR 2). */
export interface WhatsAppNoticeInput {
  tenant: { id: string; configJson: unknown };
  customer: {
    id: string;
    phoneNumber: string;
    anonymizedAt: Date | null;
    whatsappOptInAt: Date | null;
    whatsappOptOutAt: Date | null;
  };
  bookingId: string;
  template: WhatsAppTemplateKey;
  /** CRM kind of the notice; `null` when the email of the same notice is not logged either (rescheduled). */
  communicationKind: CommunicationKind | null;
  data: WhatsAppNoticeData;
}

/** Why a notice was not sent; logged as is (no PII). */
export type WhatsAppSkipReason = "NOT_CONFIGURED" | "TENANT_OFF" | "NO_CONSENT" | "ANONYMIZED" | "NO_RECIPIENT";

export type WhatsAppNoticeOutcome = "SENT" | "FAILED" | `SKIPPED_${WhatsAppSkipReason}`;

export interface WhatsAppNoticeDeps {
  /** `null` when `WHATSAPP_ACCESS_TOKEN` is not set: every notice is skipped, email stays the only channel. */
  config: WhatsAppConfig | null;
  queue: Pick<SendQueue, "enqueue">;
  send: (config: WhatsAppConfig, input: SendTemplateInput) => Promise<WhatsAppResult<string>>;
  logCommunication: (input: CommunicationLogInput) => Promise<void>;
  /** Defaults to `console`; only ids, the masked number and Meta's error code are ever passed. */
  logger?: Pick<Console, "log" | "error">;
}

/**
 * Builds the WhatsApp notice sender (WhatsApp fase 1, PR 2; gate 4.3 approved by the founder on 2026-10-04).
 *
 * A notice goes out only when all of these hold: the platform token is set, the business has WhatsApp on with a
 * sending number, the customer gave consent and did not withdraw it, the customer is not anonymized, and their phone
 * can be turned into an international number. The send waits its turn in the per-number {@link SendQueue}
 * (random pause, per-minute cap; root CLAUDE.md section 3).
 *
 * The email of the same notice is independent: callers fire this with `void` and send the email as before, so a
 * slow or failing WhatsApp never delays or changes it.
 *
 * Logs carry ids, the masked number (`+34600***123`), the skip reason and Meta's HTTP status / error code. Never the
 * token, the full number, the name or the message text (root CLAUDE.md section 4).
 *
 * @returns the sender. Its `send` never throws and resolves with what happened.
 */
export function createWhatsAppNoticeSender(deps: WhatsAppNoticeDeps) {
  const logger = deps.logger ?? console;

  async function record(input: WhatsAppNoticeInput, status: CommunicationStatus, providerMessageId?: string): Promise<void> {
    if (input.communicationKind === null) {
      return;
    }
    try {
      await deps.logCommunication({
        tenantId: input.tenant.id,
        userId: input.customer.id,
        bookingId: input.bookingId,
        kind: input.communicationKind,
        status,
        channel: CommunicationChannel.WHATSAPP,
        providerMessageId: providerMessageId ?? null,
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : "unknown error";
      logger.error(`[whatsapp] could not record communication for tenantId=${input.tenant.id}, bookingId=${input.bookingId}: ${reason}`);
    }
  }

  async function send(input: WhatsAppNoticeInput): Promise<WhatsAppNoticeOutcome> {
    const ids = `tenantId=${input.tenant.id}, bookingId=${input.bookingId}, template=${input.template}`;
    try {
      const config = deps.config;
      if (config === null) {
        return "SKIPPED_NOT_CONFIGURED";
      }
      const settings = readWhatsAppSettings(input.tenant.configJson);
      if (!isWhatsAppReady(settings) || settings.phoneNumberId === null) {
        return "SKIPPED_TENANT_OFF";
      }
      if (input.customer.anonymizedAt !== null) {
        return "SKIPPED_ANONYMIZED";
      }
      if (!hasWhatsAppConsent(input.customer)) {
        return "SKIPPED_NO_CONSENT";
      }
      const to = toWhatsAppRecipient(input.customer.phoneNumber, settings.countryCode);
      if (to === null) {
        logger.log(`[whatsapp] no international number for ${ids}, phone=${maskPhoneNumber(input.customer.phoneNumber)} — skipping`);
        return "SKIPPED_NO_RECIPIENT";
      }

      const message: SendTemplateInput = {
        phoneNumberId: settings.phoneNumberId,
        to,
        templateName: WHATSAPP_TEMPLATES[input.template].name,
        bodyParameters: buildTemplateParameters(input.template, input.data),
      };
      const result = await deps.queue.enqueue(settings.phoneNumberId, () => deps.send(config, message));
      if (result === QUEUE_FULL) {
        logger.error(`[whatsapp] send queue full for ${ids}, phone=${maskPhoneNumber(`+${to}`)} — not sent (email still goes)`);
        await record(input, CommunicationStatus.FAILED);
        return "FAILED";
      }
      if (!result.ok) {
        logger.error(
          `[whatsapp] Meta rejected ${ids}, phone=${maskPhoneNumber(`+${to}`)}: reason=${result.reason}` +
            `${result.httpStatus === undefined ? "" : `, httpStatus=${result.httpStatus}`}` +
            `${result.metaErrorCode === undefined ? "" : `, metaErrorCode=${result.metaErrorCode}`}`,
        );
        await record(input, CommunicationStatus.FAILED);
        return "FAILED";
      }
      await record(input, CommunicationStatus.SENT, result.value);
      return "SENT";
    } catch (err) {
      // Programming errors only (a missing link, a throwing dependency): never rethrown, never with the message text.
      const reason = err instanceof Error ? err.name : "unknown error";
      logger.error(`[whatsapp] unexpected failure for ${ids}: ${reason}`);
      await record(input, CommunicationStatus.FAILED);
      return "FAILED";
    }
  }

  return { send };
}

export type WhatsAppNoticeSender = ReturnType<typeof createWhatsAppNoticeSender>;
