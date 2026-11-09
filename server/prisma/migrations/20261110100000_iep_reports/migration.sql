-- CreateEnum
CREATE TYPE "IepReportType" AS ENUM ('WEEKLY', 'MONTHLY', 'MID_SEMESTER', 'SEMESTER');

-- CreateEnum
CREATE TYPE "IepReportStatus" AS ENUM ('GENERATED', 'COORDINATOR_REVIEW', 'REVISION_REQUESTED', 'DIRECTOR_REVIEW', 'APPROVED');

-- CreateEnum
CREATE TYPE "IepReviewDecision" AS ENUM ('SUBMITTED', 'COORDINATOR_APPROVED', 'COORDINATOR_REVISION_REQUESTED', 'DIRECTOR_APPROVED', 'DIRECTOR_REVISION_REQUESTED');

-- CreateTable
CREATE TABLE "iep_reports" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "report_type" "IepReportType" NOT NULL,
    "period_start" DATE NOT NULL,
    "period_end" DATE NOT NULL,
    "status" "IepReportStatus" NOT NULL DEFAULT 'GENERATED',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "iep_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "iep_report_versions" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "coverage_hash" VARCHAR(64) NOT NULL,
    "generated_by_id" UUID NOT NULL,
    "generated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iep_report_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "iep_report_reviews" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "report_version_id" UUID NOT NULL,
    "decision" "IepReviewDecision" NOT NULL,
    "comment" VARCHAR(2000),
    "actor_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iep_report_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "iep_reports_status_report_type_idx" ON "iep_reports"("status", "report_type");

-- CreateIndex
CREATE UNIQUE INDEX "iep_reports_student_id_report_type_period_start_key" ON "iep_reports"("student_id", "report_type", "period_start");

-- CreateIndex
CREATE UNIQUE INDEX "iep_report_versions_report_id_version_number_key" ON "iep_report_versions"("report_id", "version_number");

-- CreateIndex
CREATE INDEX "iep_report_reviews_report_id_created_at_idx" ON "iep_report_reviews"("report_id", "created_at");

-- AddForeignKey
ALTER TABLE "iep_reports" ADD CONSTRAINT "iep_reports_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_report_versions" ADD CONSTRAINT "iep_report_versions_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "iep_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_report_versions" ADD CONSTRAINT "iep_report_versions_generated_by_id_fkey" FOREIGN KEY ("generated_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_report_reviews" ADD CONSTRAINT "iep_report_reviews_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "iep_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_report_reviews" ADD CONSTRAINT "iep_report_reviews_report_version_id_fkey" FOREIGN KEY ("report_version_id") REFERENCES "iep_report_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_report_reviews" ADD CONSTRAINT "iep_report_reviews_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

