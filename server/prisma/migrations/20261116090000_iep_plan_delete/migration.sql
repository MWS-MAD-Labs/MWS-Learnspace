-- AlterEnum
ALTER TYPE "IepAction" ADD VALUE 'PLAN_DELETED';

-- DropForeignKey
ALTER TABLE "iep_changes" DROP CONSTRAINT "iep_changes_plan_id_fkey";

-- AlterTable
ALTER TABLE "iep_changes" ALTER COLUMN "plan_id" DROP NOT NULL,
ADD COLUMN "student_id" UUID;

-- CreateIndex
CREATE INDEX "iep_changes_student_id_created_at_idx" ON "iep_changes"("student_id", "created_at");

-- AddForeignKey
ALTER TABLE "iep_changes" ADD CONSTRAINT "iep_changes_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "iep_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_changes" ADD CONSTRAINT "iep_changes_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE SET NULL ON UPDATE CASCADE;
