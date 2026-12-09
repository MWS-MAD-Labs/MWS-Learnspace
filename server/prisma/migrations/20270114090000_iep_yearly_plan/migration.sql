-- CreateEnum
CREATE TYPE "IepGoalReviewStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'APPROVED');

-- CreateEnum
CREATE TYPE "IepWeekGoalSource" AS ENUM ('PICKED', 'CARRIED');

-- AlterEnum
ALTER TYPE "IepAction" ADD VALUE 'GOAL_APPROVED';
ALTER TYPE "IepAction" ADD VALUE 'GOAL_REVISION_REQUESTED';
ALTER TYPE "IepAction" ADD VALUE 'WEEK_GOALS_PICKED';

-- AlterTable
ALTER TABLE "iep_goals" ADD COLUMN "review_status" "IepGoalReviewStatus" NOT NULL DEFAULT 'DRAFT';
ALTER TABLE "iep_goal_versions" ADD COLUMN "baseline_score" INTEGER, ADD COLUMN "baseline_response" VARCHAR(2000);
ALTER TABLE "iep_plans" ADD COLUMN "academic_year_id" UUID;

-- CreateTable
CREATE TABLE "iep_week_goals" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "week_starting" DATE NOT NULL,
    "goal_id" UUID NOT NULL,
    "source" "IepWeekGoalSource" NOT NULL,
    "picked_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iep_week_goals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "iep_goals_plan_id_review_status_idx" ON "iep_goals"("plan_id", "review_status");
CREATE INDEX "iep_plans_student_id_academic_year_id_idx" ON "iep_plans"("student_id", "academic_year_id");
CREATE INDEX "iep_week_goals_goal_id_idx" ON "iep_week_goals"("goal_id");
CREATE UNIQUE INDEX "iep_week_goals_plan_id_week_starting_goal_id_key" ON "iep_week_goals"("plan_id", "week_starting", "goal_id");

-- AddForeignKey
ALTER TABLE "iep_plans" ADD CONSTRAINT "iep_plans_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "iep_week_goals" ADD CONSTRAINT "iep_week_goals_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "iep_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iep_week_goals" ADD CONSTRAINT "iep_week_goals_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "iep_goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: a goal of a plan that was ready, or of a week plan that was approved, is approved; one in a week plan in review waits for review.
UPDATE "iep_goals" g SET "review_status" = 'APPROVED'
FROM "iep_plans" p WHERE g."plan_id" = p."id" AND p."readiness" = 'READY' AND g."review_status" = 'DRAFT';

UPDATE "iep_goals" g SET "review_status" = 'APPROVED'
FROM "iep_week_plans" wp WHERE wp."plan_id" = g."plan_id" AND wp."week_starting" = g."introduced_week" AND wp."status" = 'APPROVED' AND g."review_status" = 'DRAFT';

UPDATE "iep_goals" g SET "review_status" = 'PENDING_REVIEW'
FROM "iep_week_plans" wp WHERE wp."plan_id" = g."plan_id" AND wp."week_starting" = g."introduced_week" AND wp."status" = 'IN_REVIEW' AND g."review_status" = 'DRAFT';

-- Backfill: each goal scored in a week is in that week, carried over when it continues an earlier goal.
INSERT INTO "iep_week_goals" ("id", "plan_id", "week_starting", "goal_id", "source", "picked_by_id")
SELECT gen_random_uuid(), w."plan_id", w."week_starting", e."goal_id",
  CASE WHEN g."origin_goal_id" IS NULL THEN 'PICKED'::"IepWeekGoalSource" ELSE 'CARRIED'::"IepWeekGoalSource" END,
  CASE WHEN g."origin_goal_id" IS NULL THEN e."author_id" ELSE NULL END
FROM "iep_evidence_entries" e
JOIN "iep_weekly_evidence" w ON w."id" = e."evidence_id"
JOIN "iep_goals" g ON g."id" = e."goal_id"
ON CONFLICT DO NOTHING;

-- Backfill: the academic year whose semester holds the first day of the plan; a plan outside every semester stays without one.
UPDATE "iep_plans" p SET "academic_year_id" = s."academic_year_id"
FROM "semesters" s WHERE p."period_start" BETWEEN s."start_date" AND s."end_date";
