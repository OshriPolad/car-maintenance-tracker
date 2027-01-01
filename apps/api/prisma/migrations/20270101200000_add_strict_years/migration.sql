-- AlterTable
ALTER TABLE "ServiceTemplate" ADD COLUMN "registryStrictYears" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
