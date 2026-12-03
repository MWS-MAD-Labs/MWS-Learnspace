-- CreateEnum
CREATE TYPE "ReviewStage" AS ENUM ('COORDINATOR', 'VICE_PRINCIPAL', 'PRINCIPAL');

-- AlterTable
ALTER TABLE "class_narratives" ADD COLUMN "review_stage" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "class_narrative_reviews" ADD COLUMN "stage" "ReviewStage";

-- CreateTable
CREATE TABLE "unit_review_chains" (
    "id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "stages" "ReviewStage"[],
    "updated_by_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "unit_review_chains_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "unit_review_chains_unit_id_key" ON "unit_review_chains"("unit_id");
ALTER TABLE "unit_review_chains" ADD CONSTRAINT "unit_review_chains_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;
