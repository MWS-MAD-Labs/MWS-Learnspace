-- The scale a subject of a grade is marked on, and the monthly report of a class with its subjects.
CREATE TYPE "ReportScale" AS ENUM ('EXPLORING', 'BEGINNER');
CREATE TYPE "ClassReportStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'APPROVED');

ALTER TABLE "grade_subjects" ADD COLUMN "scale" "ReportScale" NOT NULL DEFAULT 'BEGINNER';

CREATE TABLE "class_reports" (
    "id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "month" DATE NOT NULL,
    "status" "ClassReportStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "class_reports_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "class_reports_class_id_month_key" ON "class_reports"("class_id", "month");

CREATE TABLE "class_report_subjects" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "subject_name" VARCHAR(100) NOT NULL,
    "scale" "ReportScale" NOT NULL,
    "focus" VARCHAR(4000) NOT NULL DEFAULT '',
    "objectives" JSONB NOT NULL DEFAULT '[]',
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "class_report_subjects_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "class_report_subjects_report_id_subject_id_key" ON "class_report_subjects"("report_id", "subject_id");

ALTER TABLE "class_reports" ADD CONSTRAINT "class_reports_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "class_reports" ADD CONSTRAINT "class_reports_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "class_report_subjects" ADD CONSTRAINT "class_report_subjects_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "class_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "class_report_subjects" ADD CONSTRAINT "class_report_subjects_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "class_report_subjects" ADD CONSTRAINT "class_report_subjects_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
