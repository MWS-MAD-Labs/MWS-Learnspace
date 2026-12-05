-- AlterTable
ALTER TABLE "iep_catalog_items" ADD COLUMN "central_id" VARCHAR(64);

-- CreateIndex
CREATE UNIQUE INDEX "iep_catalog_items_central_id_key" ON "iep_catalog_items"("central_id");
