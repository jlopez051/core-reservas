import type { CommunicationChannel, CommunicationKind, CommunicationStatus } from "@prisma/client";
import { prisma } from "./prisma-client";

/** One customer-facing notice attempt (Hito 20f, CRM Fase 2 A2; WhatsApp fase 1).
 * Holds no message body and no recipient address or number. */
export interface CommunicationLogInput {
  tenantId: string;
  userId: string;
  bookingId: string | null;
  kind: CommunicationKind;
  status: CommunicationStatus;
  /** Defaults to `EMAIL` (the column default). */
  channel?: CommunicationChannel;
  providerMessageId?: string | null;
}

/** Write side of `UserCommunication`. The CRM reads it through
 * `crm.repository.ts#findCommunications`. */
export const communicationRepository = {
  async create(input: CommunicationLogInput): Promise<void> {
    await prisma.userCommunication.create({
      data: {
        tenantId: input.tenantId,
        userId: input.userId,
        bookingId: input.bookingId,
        kind: input.kind,
        status: input.status,
        ...(input.channel ? { channel: input.channel } : {}),
        providerMessageId: input.providerMessageId ?? null,
      },
    });
  },
};
