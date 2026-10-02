-- CreateEnum
CREATE TYPE "CommunicationChannel" AS ENUM ('EMAIL');

-- CreateEnum
CREATE TYPE "CommunicationKind" AS ENUM ('BOOKING_CONFIRMED', 'BOOKING_REJECTED', 'BOOKING_CANCELLED_AFTER_CONFIRMED');

-- CreateEnum
CREATE TYPE "CommunicationStatus" AS ENUM ('SENT', 'FAILED', 'SKIPPED_NO_EMAIL');

-- AlterEnum
ALTER TYPE "BookingStatus" ADD VALUE 'NO_SHOW';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "anonymizedAt" TIMESTAMP(3),
ADD COLUMN     "marketingConsent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "marketingConsentAt" TIMESTAMP(3),
ADD COLUMN     "marketingConsentSource" TEXT;

-- CreateTable
CREATE TABLE "UserCommunication" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bookingId" TEXT,
    "channel" "CommunicationChannel" NOT NULL DEFAULT 'EMAIL',
    "kind" "CommunicationKind" NOT NULL,
    "status" "CommunicationStatus" NOT NULL,
    "providerMessageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserCommunication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserCommunication_tenantId_userId_createdAt_idx" ON "UserCommunication"("tenantId", "userId", "createdAt");

-- AddForeignKey
ALTER TABLE "UserCommunication" ADD CONSTRAINT "UserCommunication_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserCommunication" ADD CONSTRAINT "UserCommunication_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Supabase: RLS sin políticas (la app entra con el rol postgres, que tiene BYPASSRLS).
-- Incluye las tablas de la Fase 1 del CRM, cuya migración no lo activaba.
ALTER TABLE "UserCommunication" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "UserNote" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Tag" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "UserTag" ENABLE ROW LEVEL SECURITY;
