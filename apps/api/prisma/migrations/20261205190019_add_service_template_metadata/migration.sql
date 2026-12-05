-- AlterTable
ALTER TABLE "ServiceTemplate" ADD COLUMN     "cost" JSONB,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "sourcesCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "vehicleType" "VehicleType" NOT NULL DEFAULT 'CAR',
ADD COLUMN     "verified" BOOLEAN NOT NULL DEFAULT false;
