-- What is said of each student in the monthly report of a class: by the homeroom teacher, and by the teacher of each subject.
CREATE TABLE "student_reports" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "areas_of_growth" VARCHAR(4000) NOT NULL DEFAULT '',
    "goals_next_month" VARCHAR(4000) NOT NULL DEFAULT '',
    "classroom_support" VARCHAR(4000) NOT NULL DEFAULT '',
    "parental_support" VARCHAR(4000) NOT NULL DEFAULT '',
    "closing" VARCHAR(200) NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_reports_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "student_reports_report_id_student_id_key" ON "student_reports"("report_id", "student_id");

CREATE TABLE "student_report_subjects" (
    "id" UUID NOT NULL,
    "student_report_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "highlight" VARCHAR(4000) NOT NULL DEFAULT '',
    "levels" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_report_subjects_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "student_report_subjects_student_report_id_subject_id_key" ON "student_report_subjects"("student_report_id", "subject_id");

ALTER TABLE "student_reports" ADD CONSTRAINT "student_reports_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "class_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_reports" ADD CONSTRAINT "student_reports_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "student_reports" ADD CONSTRAINT "student_reports_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "student_report_subjects" ADD CONSTRAINT "student_report_subjects_student_report_id_fkey" FOREIGN KEY ("student_report_id") REFERENCES "student_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_report_subjects" ADD CONSTRAINT "student_report_subjects_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "student_report_subjects" ADD CONSTRAINT "student_report_subjects_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
