-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "coverImageUrl" TEXT,
ADD COLUMN     "currencyCode" TEXT NOT NULL DEFAULT 'EUR';
