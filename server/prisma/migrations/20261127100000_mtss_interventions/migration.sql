-- CreateEnum
CREATE TYPE "MtssInterventionStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "MtssFrequency" AS ENUM ('BIWEEKLY', 'WEEKLY', 'TWICE_WEEKLY', 'DAILY');

-- CreateEnum
CREATE TYPE "MtssSkipReason" AS ENUM ('STUDENT_ABSENT', 'SCHOOL_HOLIDAY', 'SCHEDULE_CONFLICT', 'TEACHER_UNAVAILABLE');

-- CreateEnum
CREATE TYPE "MtssSignal" AS ENUM ('EMERGING', 'DEVELOPING', 'CONSISTENT');

-- CreateEnum
CREATE TYPE "MtssWeeklyFocus" AS ENUM ('CONTINUE', 'TRY_SOMETHING_NEW', 'NEEDS_SUPPORT');

-- CreateEnum
CREATE TYPE "MtssOutcome" AS ENUM ('GOAL_MET', 'PARTIAL_PROGRESS', 'NO_PROGRESS', 'STUDENT_LEFT', 'NO_LONGER_NEEDED');

-- CreateEnum
CREATE TYPE "MtssNextStep" AS ENUM ('FADE', 'CONTINUE_SAME_SUPPORT', 'INTENSIFY', 'CLOSE');

-- CreateEnum
CREATE TYPE "MtssPauseReason" AS ENUM ('STUDENT_ABSENT_LONG', 'SCHOOL_BREAK', 'WAITING_FOR_TEAM', 'OTHER');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MtssAction" ADD VALUE 'INTERVENTION_STARTED';
ALTER TYPE "MtssAction" ADD VALUE 'INTERVENTION_EDITED';
ALTER TYPE "MtssAction" ADD VALUE 'INTERVENTION_PAUSED';
ALTER TYPE "MtssAction" ADD VALUE 'INTERVENTION_RESUMED';
ALTER TYPE "MtssAction" ADD VALUE 'INTERVENTION_ENDED';
ALTER TYPE "MtssAction" ADD VALUE 'INTERVENTION_OWNER_CHANGED';
ALTER TYPE "MtssAction" ADD VALUE 'CHECK_IN_RECORDED';
ALTER TYPE "MtssAction" ADD VALUE 'CHECK_IN_EDITED';

-- AlterTable
ALTER TABLE "mtss_safety_screens" ADD COLUMN     "intervention_id" UUID,
ALTER COLUMN "case_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "mtss_changes" ADD COLUMN     "intervention_id" UUID;

-- CreateTable
CREATE TABLE "mtss_interventions" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "focus_area_id" UUID NOT NULL,
    "tier" "MtssTier" NOT NULL,
    "status" "MtssInterventionStatus" NOT NULL DEFAULT 'ACTIVE',
    "goal_template_id" UUID NOT NULL,
    "goal_title" VARCHAR(100) NOT NULL,
    "mode" "MtssProgressMode" NOT NULL,
    "unit" VARCHAR(30),
    "direction" "MtssDirection",
    "baseline_value" DECIMAL(12,2),
    "target_value" DECIMAL(12,2),
    "baseline_signal" "MtssSignal",
    "criterion" "MtssCriterion" NOT NULL,
    "frequency" "MtssFrequency" NOT NULL,
    "duration_weeks" INTEGER NOT NULL,
    "started_on" DATE NOT NULL,
    "review_on" DATE NOT NULL,
    "owner_id" UUID NOT NULL,
    "opened_by_id" UUID NOT NULL,
    "pause_reason" "MtssPauseReason",
    "paused_at" TIMESTAMP(3),
    "outcome" "MtssOutcome",
    "next_step" "MtssNextStep",
    "completed_at" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mtss_interventions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mtss_intervention_strategies" (
    "intervention_id" UUID NOT NULL,
    "strategy_id" UUID NOT NULL,

    CONSTRAINT "mtss_intervention_strategies_pkey" PRIMARY KEY ("intervention_id","strategy_id")
);

-- CreateTable
CREATE TABLE "mtss_check_ins" (
    "id" UUID NOT NULL,
    "intervention_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "performed" BOOLEAN NOT NULL,
    "skip_reason" "MtssSkipReason",
    "value" DECIMAL(12,2),
    "signal" "MtssSignal",
    "note" VARCHAR(500),
    "weekly_focus" "MtssWeeklyFocus",
    "author_id" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mtss_check_ins_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mtss_interventions_class_id_status_idx" ON "mtss_interventions"("class_id", "status");

-- CreateIndex
CREATE INDEX "mtss_interventions_student_id_status_idx" ON "mtss_interventions"("student_id", "status");

-- CreateIndex
CREATE INDEX "mtss_interventions_owner_id_idx" ON "mtss_interventions"("owner_id");

-- CreateIndex
CREATE INDEX "mtss_intervention_strategies_strategy_id_idx" ON "mtss_intervention_strategies"("strategy_id");

-- CreateIndex
CREATE UNIQUE INDEX "mtss_check_ins_intervention_id_date_key" ON "mtss_check_ins"("intervention_id", "date");

-- CreateIndex
CREATE INDEX "mtss_safety_screens_intervention_id_completed_at_idx" ON "mtss_safety_screens"("intervention_id", "completed_at");

-- CreateIndex
CREATE INDEX "mtss_changes_intervention_id_created_at_idx" ON "mtss_changes"("intervention_id", "created_at");

-- AddForeignKey
ALTER TABLE "mtss_safety_screens" ADD CONSTRAINT "mtss_safety_screens_intervention_id_fkey" FOREIGN KEY ("intervention_id") REFERENCES "mtss_interventions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_changes" ADD CONSTRAINT "mtss_changes_intervention_id_fkey" FOREIGN KEY ("intervention_id") REFERENCES "mtss_interventions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_interventions" ADD CONSTRAINT "mtss_interventions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_interventions" ADD CONSTRAINT "mtss_interventions_focus_area_id_fkey" FOREIGN KEY ("focus_area_id") REFERENCES "mtss_focus_areas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_interventions" ADD CONSTRAINT "mtss_interventions_goal_template_id_fkey" FOREIGN KEY ("goal_template_id") REFERENCES "mtss_goal_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_interventions" ADD CONSTRAINT "mtss_interventions_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_interventions" ADD CONSTRAINT "mtss_interventions_opened_by_id_fkey" FOREIGN KEY ("opened_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_intervention_strategies" ADD CONSTRAINT "mtss_intervention_strategies_intervention_id_fkey" FOREIGN KEY ("intervention_id") REFERENCES "mtss_interventions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_intervention_strategies" ADD CONSTRAINT "mtss_intervention_strategies_strategy_id_fkey" FOREIGN KEY ("strategy_id") REFERENCES "mtss_strategies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_check_ins" ADD CONSTRAINT "mtss_check_ins_intervention_id_fkey" FOREIGN KEY ("intervention_id") REFERENCES "mtss_interventions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_check_ins" ADD CONSTRAINT "mtss_check_ins_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Only one intervention runs or is paused for a student and focus area at a time. Prisma cannot say a partial unique index.
CREATE UNIQUE INDEX "mtss_interventions_one_open_per_area" ON "mtss_interventions"("student_id", "focus_area_id") WHERE "status" IN ('ACTIVE', 'PAUSED');

-- A safety screen belongs to a case or to an intervention, never to both and never to neither.
ALTER TABLE "mtss_safety_screens" ADD CONSTRAINT "mtss_safety_screens_one_owner" CHECK (("case_id" IS NULL) <> ("intervention_id" IS NULL));
