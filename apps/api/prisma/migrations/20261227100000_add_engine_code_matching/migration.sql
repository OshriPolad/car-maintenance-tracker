-- AlterTable
ALTER TABLE "Vehicle" ADD COLUMN "engineCode" TEXT;

-- AlterTable
ALTER TABLE "ServiceTemplate" ADD COLUMN "registryEngineCodes" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "engineCodeRequired" BOOLEAN NOT NULL DEFAULT false;
