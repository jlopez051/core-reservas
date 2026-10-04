-- WhatsApp fase 1 (gate 4.1 approved by the founder on 2026-10-04). Additive only.

-- AlterEnum
ALTER TYPE "CommunicationChannel" ADD VALUE 'WHATSAPP';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "whatsappOptInAt" TIMESTAMP(3),
ADD COLUMN     "whatsappOptInSource" TEXT,
ADD COLUMN     "whatsappOptOutAt" TIMESTAMP(3);
