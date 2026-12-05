-- CreateEnum
CREATE TYPE "IepWeekPlanStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'REVISION_REQUESTED', 'APPROVED');

-- AlterEnum
ALTER TYPE "IepAction" ADD VALUE 'WEEK_SUBMITTED';
ALTER TYPE "IepAction" ADD VALUE 'WEEK_APPROVED';
ALTER TYPE "IepAction" ADD VALUE 'WEEK_REVISION_REQUESTED';

-- AlterTable
ALTER TABLE "iep_goals" ADD COLUMN "introduced_week" DATE;
ALTER TABLE "iep_goal_versions" ADD COLUMN "week_starting" DATE;

-- CreateTable
CREATE TABLE "iep_week_plans" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "week_starting" DATE NOT NULL,
    "status" "IepWeekPlanStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "submitted_at" TIMESTAMP(3),
    "decided_by_id" UUID,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "iep_week_plans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "iep_week_plans_plan_id_week_starting_key" ON "iep_week_plans"("plan_id", "week_starting");

-- AddForeignKey
ALTER TABLE "iep_week_plans" ADD CONSTRAINT "iep_week_plans_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "iep_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: what exists was written for the first week of its plan, and a plan that was ready has its first week and every week
-- already written approved.
UPDATE "iep_goals" g SET "introduced_week" = p."period_start" FROM "iep_plans" p WHERE g."plan_id" = p."id";
UPDATE "iep_goal_versions" v SET "week_starting" = p."period_start" FROM "iep_goals" g JOIN "iep_plans" p ON p."id" = g."plan_id" WHERE v."goal_id" = g."id";
INSERT INTO "iep_week_plans" ("id", "plan_id", "week_starting", "status", "decided_at", "updated_at")
SELECT gen_random_uuid(), weeks."plan_id", weeks."week_starting", 'APPROVED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM (
  SELECT p."id" AS "plan_id", p."period_start" AS "week_starting" FROM "iep_plans" p WHERE p."readiness" = 'READY'
  UNION
  SELECT e."plan_id", e."week_starting" FROM "iep_weekly_evidence" e JOIN "iep_plans" p ON p."id" = e."plan_id" WHERE p."readiness" = 'READY'
) weeks;
