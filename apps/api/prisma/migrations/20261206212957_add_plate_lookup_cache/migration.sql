-- CreateTable
CREATE TABLE "PlateLookupCache" (
    "plate" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "schemaVersion" INTEGER NOT NULL DEFAULT 1,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlateLookupCache_pkey" PRIMARY KEY ("plate")
);

-- CreateIndex
CREATE INDEX "PlateLookupCache_expiresAt_idx" ON "PlateLookupCache"("expiresAt");
