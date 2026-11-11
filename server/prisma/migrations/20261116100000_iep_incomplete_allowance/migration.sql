-- AlterEnum
ALTER TYPE "IepAction" ADD VALUE 'INCOMPLETE_ALLOWED';
ALTER TYPE "IepAction" ADD VALUE 'INCOMPLETE_REVOKED';

-- CreateTable
CREATE TABLE "iep_incomplete_allowances" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "report_type" "IepReportType" NOT NULL,
    "period_start" DATE NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "granted_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iep_incomplete_allowances_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "iep_incomplete_allowances_student_id_report_type_period_sta_key" ON "iep_incomplete_allowances"("student_id", "report_type", "period_start");

-- AddForeignKey
ALTER TABLE "iep_incomplete_allowances" ADD CONSTRAINT "iep_incomplete_allowances_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_incomplete_allowances" ADD CONSTRAINT "iep_incomplete_allowances_granted_by_id_fkey" FOREIGN KEY ("granted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
