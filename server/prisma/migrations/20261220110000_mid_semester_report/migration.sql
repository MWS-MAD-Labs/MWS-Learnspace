-- The Mid Semester report of a class lives beside the monthly report: a kind, the semester, the texts of a student in an activity, and the Gallery of an activity.
CREATE TYPE "ClassReportKind" AS ENUM ('MONTHLY', 'MID_SEMESTER');

ALTER TABLE "class_reports" ADD COLUMN "kind" "ClassReportKind" NOT NULL DEFAULT 'MONTHLY';
ALTER TABLE "class_reports" ADD COLUMN "semester_id" UUID;
ALTER TABLE "class_reports" ADD CONSTRAINT "class_reports_semester_id_fkey" FOREIGN KEY ("semester_id") REFERENCES "semesters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

DROP INDEX "class_reports_class_id_month_key";
CREATE UNIQUE INDEX "class_reports_class_id_kind_month_key" ON "class_reports"("class_id", "kind", "month");

ALTER TABLE "student_report_subjects" ADD COLUMN "texts" JSONB NOT NULL DEFAULT '{}';

ALTER TABLE "class_report_photos" ADD COLUMN "subject_id" UUID;
ALTER TABLE "class_report_photos" ADD CONSTRAINT "class_report_photos_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "class_report_photos_subject_id_idx" ON "class_report_photos"("subject_id");
