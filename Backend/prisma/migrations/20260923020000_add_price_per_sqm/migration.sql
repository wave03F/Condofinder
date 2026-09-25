-- Add pricePerSqm maintained column for sort + cursor pagination (Req 7.8)
-- Add with a default so existing rows backfill, then backfill precisely and
-- drop the default (application maintains the value going forward).
ALTER TABLE "Listing" ADD COLUMN "pricePerSqm" DOUBLE PRECISION NOT NULL DEFAULT 0;

UPDATE "Listing"
SET "pricePerSqm" = CASE
  WHEN "areaSqm" > 0 THEN ("price"::double precision / "areaSqm"::double precision)
  ELSE 0
END;

ALTER TABLE "Listing" ALTER COLUMN "pricePerSqm" DROP DEFAULT;

-- Sort/pagination indexes (Req 7.8)
CREATE INDEX "Listing_status_price_id_idx" ON "Listing"("status", "price", "id");
CREATE INDEX "Listing_status_pricePerSqm_id_idx" ON "Listing"("status", "pricePerSqm", "id");
