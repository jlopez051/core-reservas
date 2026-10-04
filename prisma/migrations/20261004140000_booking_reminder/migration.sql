-- Hito 26c (gate 4.1 approved by the founder on 2026-10-04). Additive only.

-- AlterEnum
ALTER TYPE "CommunicationKind" ADD VALUE 'BOOKING_REMINDER';

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "reminderSentAt" TIMESTAMP(3);
