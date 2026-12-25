-- AlterEnum
ALTER TYPE "ReminderStatus" ADD VALUE 'FAILED';

-- AlterTable
-- targetKey is required. Rows that existed before this migration get their own id as the key,
-- so the unique index below can be created whatever the table holds.
ALTER TABLE "Reminder" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastError" TEXT,
ADD COLUMN     "targetKey" TEXT;

UPDATE "Reminder" SET "targetKey" = "id" WHERE "targetKey" IS NULL;

ALTER TABLE "Reminder" ALTER COLUMN "targetKey" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Reminder_vehicleId_type_targetKey_key" ON "Reminder"("vehicleId", "type", "targetKey");
