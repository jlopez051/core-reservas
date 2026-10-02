import type { CommunicationKind, CommunicationStatus } from "@prisma/client";
import { prisma } from "./prisma-client";

/** One customer-facing email attempt (Hito 20f, CRM Fase 2 A2). Holds no
 * email body and no recipient address. */
export interface CommunicationLogInput {
  tenantId: string;
  userId: string;
  bookingId: string | null;
  kind: CommunicationKind;
  status: CommunicationStatus;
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
        providerMessageId: input.providerMessageId ?? null,
      },
    });
  },
};
