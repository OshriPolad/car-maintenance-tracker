-- CreateTable
CREATE TABLE "plate_lookup_cache" (
    "plate" TEXT NOT NULL,
    "payload" JSONB,
    "schema_version" INTEGER NOT NULL DEFAULT 1,
    "fetched_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plate_lookup_cache_pkey" PRIMARY KEY ("plate")
);

-- CreateIndex
CREATE INDEX "plate_lookup_cache_expires_at_idx" ON "plate_lookup_cache"("expires_at");
