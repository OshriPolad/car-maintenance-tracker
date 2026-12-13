-- AlterTable
ALTER TABLE "ServiceTemplate" ADD COLUMN     "registryMakes" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "registryModels" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Vehicle" ADD COLUMN     "lastServiceDate" TIMESTAMP(3),
ADD COLUMN     "lastServiceKm" INTEGER;
