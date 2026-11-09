-- CreateEnum
CREATE TYPE "IepEvidenceStatus" AS ENUM ('DRAFT', 'SUBMITTED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "IepAction" ADD VALUE 'EVIDENCE_SUBMITTED';
ALTER TYPE "IepAction" ADD VALUE 'EVIDENCE_REOPENED';
ALTER TYPE "IepAction" ADD VALUE 'GOAL_ACHIEVED';

-- AlterTable
ALTER TABLE "iep_changes" ADD COLUMN     "evidence_id" UUID;

-- CreateTable
CREATE TABLE "iep_weekly_evidence" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "week_starting" DATE NOT NULL,
    "status" "IepEvidenceStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "author_id" UUID NOT NULL,
    "submitted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "iep_weekly_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "iep_evidence_entries" (
    "id" UUID NOT NULL,
    "evidence_id" UUID NOT NULL,
    "goal_id" UUID NOT NULL,
    "goal_version_id" UUID NOT NULL,
    "goal_lifecycle_version" INTEGER NOT NULL,
    "score" INTEGER NOT NULL,
    "achievement_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "strategy_support" VARCHAR(2000) NOT NULL,
    "response_outcome" VARCHAR(4000) NOT NULL,
    "strengths" VARCHAR(2000) NOT NULL,
    "support_needs" VARCHAR(2000) NOT NULL,
    "home_school_connection" VARCHAR(2000) NOT NULL,
    "activity" VARCHAR(500),
    "setting" VARCHAR(500),
    "frequency" VARCHAR(500),
    "author_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "iep_evidence_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "iep_weekly_evidence_student_id_week_starting_key" ON "iep_weekly_evidence"("student_id", "week_starting");

-- CreateIndex
CREATE UNIQUE INDEX "iep_evidence_entries_evidence_id_goal_id_key" ON "iep_evidence_entries"("evidence_id", "goal_id");

-- AddForeignKey
ALTER TABLE "iep_changes" ADD CONSTRAINT "iep_changes_evidence_id_fkey" FOREIGN KEY ("evidence_id") REFERENCES "iep_weekly_evidence"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_weekly_evidence" ADD CONSTRAINT "iep_weekly_evidence_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_weekly_evidence" ADD CONSTRAINT "iep_weekly_evidence_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_evidence_entries" ADD CONSTRAINT "iep_evidence_entries_evidence_id_fkey" FOREIGN KEY ("evidence_id") REFERENCES "iep_weekly_evidence"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_evidence_entries" ADD CONSTRAINT "iep_evidence_entries_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "iep_goals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_evidence_entries" ADD CONSTRAINT "iep_evidence_entries_goal_version_id_fkey" FOREIGN KEY ("goal_version_id") REFERENCES "iep_goal_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_evidence_entries" ADD CONSTRAINT "iep_evidence_entries_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

