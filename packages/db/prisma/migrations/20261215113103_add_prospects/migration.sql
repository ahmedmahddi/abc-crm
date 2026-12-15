-- CreateEnum
CREATE TYPE "ProspectStatus" AS ENUM ('ACTIVE', 'CONVERTED', 'ARCHIVED');

-- AlterTable
ALTER TABLE "Mission" ADD COLUMN     "prospectId" TEXT,
ALTER COLUMN "clientId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "Prospect" (
    "id" TEXT NOT NULL,
    "companyName" TEXT,
    "fiscalNumber" TEXT,
    "address" TEXT,
    "zone" TEXT,
    "activitySector" TEXT,
    "applicationDomain" TEXT,
    "contactName" TEXT,
    "contactPosition" TEXT,
    "contactPhone" TEXT,
    "contactEmail" TEXT,
    "notes" TEXT,
    "color" TEXT NOT NULL DEFAULT '#125885',
    "status" "ProspectStatus" NOT NULL DEFAULT 'ACTIVE',
    "convertedClientId" TEXT,
    "convertedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Prospect_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Prospect_convertedClientId_key" ON "Prospect"("convertedClientId");

-- CreateIndex
CREATE INDEX "Prospect_companyName_idx" ON "Prospect"("companyName");

-- CreateIndex
CREATE INDEX "Prospect_status_idx" ON "Prospect"("status");

-- CreateIndex
CREATE INDEX "Mission_prospectId_idx" ON "Mission"("prospectId");

-- AddForeignKey
ALTER TABLE "Mission" ADD CONSTRAINT "Mission_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "Prospect"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prospect" ADD CONSTRAINT "Prospect_convertedClientId_fkey" FOREIGN KEY ("convertedClientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A mission belongs to exactly one client or one prospect.
ALTER TABLE "Mission" ADD CONSTRAINT "Mission_client_or_prospect_check" CHECK (num_nonnulls("clientId", "prospectId") = 1);

-- Keep the Supabase Data API closed, as for every other CRM table.
ALTER TABLE public."Prospect" ENABLE ROW LEVEL SECURITY;
