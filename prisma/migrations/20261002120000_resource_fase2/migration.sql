-- Hito 21c (gate 4.1 approved by the founder on 2026-10-02). Additive only.

-- CreateEnum
CREATE TYPE "ResourceKind" AS ENUM ('PERSON', 'SPACE');

-- AlterTable
ALTER TABLE "Operator" ADD COLUMN     "displayName" TEXT,
ADD COLUMN     "resourceId" TEXT;

-- AlterTable
ALTER TABLE "Resource" ADD COLUMN     "kind" "ResourceKind" NOT NULL DEFAULT 'PERSON',
ADD COLUMN     "workingHours" JSONB;

-- CreateTable
CREATE TABLE "ResourceService" (
    "resourceId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,

    CONSTRAINT "ResourceService_pkey" PRIMARY KEY ("resourceId","serviceId")
);

-- CreateTable
CREATE TABLE "ResourceTimeOff" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResourceTimeOff_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ResourceService_serviceId_idx" ON "ResourceService"("serviceId");

-- CreateIndex
CREATE INDEX "ResourceTimeOff_resourceId_startTime_idx" ON "ResourceTimeOff"("resourceId", "startTime");

-- CreateIndex
CREATE INDEX "ResourceTimeOff_tenantId_idx" ON "ResourceTimeOff"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Operator_resourceId_key" ON "Operator"("resourceId");

-- AddForeignKey
ALTER TABLE "ResourceService" ADD CONSTRAINT "ResourceService_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "Resource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceService" ADD CONSTRAINT "ResourceService_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceTimeOff" ADD CONSTRAINT "ResourceTimeOff_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceTimeOff" ADD CONSTRAINT "ResourceTimeOff_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "Resource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Operator" ADD CONSTRAINT "Operator_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "Resource"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Same convention as 20261002010000_crm_fase2a: RLS on, no policies for public roles
-- (the app reaches the database only through the Express API).
ALTER TABLE "ResourceService" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ResourceTimeOff" ENABLE ROW LEVEL SECURITY;
