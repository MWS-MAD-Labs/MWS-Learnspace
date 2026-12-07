-- CreateEnum
CREATE TYPE "IepEvidenceReview" AS ENUM ('IN_REVIEW', 'REVISION_REQUESTED', 'APPROVED');

-- AlterTable
ALTER TABLE "iep_weekly_evidence" ADD COLUMN "review_status" "IepEvidenceReview",
ADD COLUMN "review_note" VARCHAR(1000),
ADD COLUMN "reviewed_by" UUID,
ADD COLUMN "reviewed_at" TIMESTAMP(3);

-- Weeks submitted before there was a review count as approved.
UPDATE "iep_weekly_evidence" SET "review_status" = 'APPROVED' WHERE "status" = 'SUBMITTED';
