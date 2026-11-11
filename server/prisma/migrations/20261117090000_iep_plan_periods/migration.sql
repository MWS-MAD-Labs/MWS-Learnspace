-- The IEP changes from one plan for a whole student to one plan for each period. The data of IEP is not carried over:
-- nothing of it is in use yet, and the seed of the UAT mode makes it again.
TRUNCATE TABLE
  "iep_report_acknowledgments",
  "iep_report_publications",
  "iep_report_reviews",
  "iep_report_versions",
  "iep_reports",
  "iep_evidence_entries",
  "iep_weekly_evidence",
  "iep_plan_notes",
  "iep_changes",
  "iep_goal_owners",
  "iep_goal_versions",
  "iep_goals",
  "iep_incomplete_allowances",
  "iep_plans"
CASCADE;

-- AlterEnum
BEGIN;
CREATE TYPE "IepReportType_new" AS ENUM ('PLAN', 'MID_SEMESTER', 'SEMESTER');
ALTER TABLE "iep_incomplete_allowances" DROP COLUMN "report_type";
ALTER TABLE "iep_reports" ALTER COLUMN "report_type" TYPE "IepReportType_new" USING ("report_type"::text::"IepReportType_new");
ALTER TYPE "IepReportType" RENAME TO "IepReportType_old";
ALTER TYPE "IepReportType_new" RENAME TO "IepReportType";
DROP TYPE "public"."IepReportType_old";
COMMIT;

-- DropIndex
DROP INDEX "iep_plans_student_id_key";

-- DropIndex
DROP INDEX "iep_weekly_evidence_student_id_week_starting_key";

-- DropForeignKey
ALTER TABLE "iep_incomplete_allowances" DROP CONSTRAINT "iep_incomplete_allowances_student_id_fkey";

-- AlterTable
ALTER TABLE "iep_incomplete_allowances" DROP COLUMN "period_start",
DROP COLUMN "student_id",
ADD COLUMN "plan_id" UUID NOT NULL;

-- AlterTable
ALTER TABLE "iep_goal_versions" DROP COLUMN "effective_from",
DROP COLUMN "effective_to";

-- AlterTable
ALTER TABLE "iep_plans" ADD COLUMN "closed_at" TIMESTAMP(3),
ADD COLUMN "copied_from_id" UUID,
ADD COLUMN "period_end" DATE NOT NULL,
ADD COLUMN "period_start" DATE NOT NULL,
ADD COLUMN "weeks" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "iep_reports" ADD COLUMN "plan_id" UUID;

-- AlterTable
ALTER TABLE "iep_weekly_evidence" ADD COLUMN "plan_id" UUID NOT NULL;

-- CreateIndex
CREATE INDEX "iep_plans_student_id_period_start_idx" ON "iep_plans"("student_id", "period_start");

-- CreateIndex
CREATE UNIQUE INDEX "iep_incomplete_allowances_plan_id_key" ON "iep_incomplete_allowances"("plan_id");

-- CreateIndex
CREATE UNIQUE INDEX "iep_reports_plan_id_key" ON "iep_reports"("plan_id");

-- CreateIndex
CREATE UNIQUE INDEX "iep_weekly_evidence_plan_id_week_starting_key" ON "iep_weekly_evidence"("plan_id", "week_starting");

-- CreateIndex
CREATE INDEX "iep_weekly_evidence_student_id_week_starting_idx" ON "iep_weekly_evidence"("student_id", "week_starting");

-- AddForeignKey
ALTER TABLE "iep_plans" ADD CONSTRAINT "iep_plans_copied_from_id_fkey" FOREIGN KEY ("copied_from_id") REFERENCES "iep_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_incomplete_allowances" ADD CONSTRAINT "iep_incomplete_allowances_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "iep_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_reports" ADD CONSTRAINT "iep_reports_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "iep_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_weekly_evidence" ADD CONSTRAINT "iep_weekly_evidence_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "iep_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
