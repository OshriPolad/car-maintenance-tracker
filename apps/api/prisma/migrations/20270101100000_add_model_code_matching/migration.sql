-- AlterTable
ALTER TABLE "Vehicle" ADD COLUMN "modelCode" TEXT;

-- AlterTable
ALTER TABLE "ServiceTemplate" ADD COLUMN "registryModelCodes" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "registryStrictModels" TEXT[] DEFAULT ARRAY[]::TEXT[];
